"use client"

import "@livekit/components-styles"
import "./call.css"

import {
  ConnectionStateToast,
  GridLayout,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useParticipantAttribute,
  useTrackRefContext,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react"
import { Track, VideoPresets, type RoomOptions } from "livekit-client"
import { Maximize, Minimize, Pin, PinOff } from "lucide-react"
import { useEffect, useRef, useState, type RefObject } from "react"
import { toast } from "sonner"

import { CALL_LOOK_ATTRIBUTE, getCallLook } from "@/lib/call-options"

import { CallControls } from "./call-controls"

const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  stopLocalTrackOnUnpublish: true,
  disconnectOnPageLeave: true,
  videoCaptureDefaults: { resolution: VideoPresets.h360.resolution },
}

function getPinKey(track: TrackReferenceOrPlaceholder) {
  if (track.source === Track.Source.Camera && !track.participant.isLocal) {
    return `camera:${track.participant.identity}`
  }
  if (track.source === Track.Source.ScreenShare && track.publication?.trackSid) {
    return `screen:${track.publication.trackSid}`
  }
}

function getPinLabel(track: TrackReferenceOrPlaceholder) {
  const name = track.participant.name
  if (track.source === Track.Source.ScreenShare) {
    if (track.participant.isLocal) return "Your shared screen"
    return name ? `${name}’s screen` : "Shared screen"
  }
  return name || "Participant"
}

function CallVideo({ track, quiet }: { track: TrackReferenceOrPlaceholder; quiet?: boolean }) {
  const look = useParticipantAttribute(CALL_LOOK_ATTRIBUTE, { participant: track.participant })

  return (
    <ParticipantTile
      trackRef={track}
      disableSpeakingIndicator={quiet}
      data-camera-look={track.source === Track.Source.Camera ? getCallLook(look) : undefined}
    />
  )
}

function CallTile({ onPin }: { onPin: (key: string) => void }) {
  const track = useTrackRefContext()
  const pinKey = getPinKey(track)
  const pinLabel = `Pin ${getPinLabel(track)}`

  return (
    <div className="board-call-tile">
      <CallVideo track={track} />
      {pinKey && (
        <button
          type="button"
          className="board-call-view-button"
          aria-label={pinLabel}
          title={pinLabel}
          data-pin-target={pinKey}
          onClick={() => onPin(pinKey)}
        >
          <Pin aria-hidden="true" /> Pin
        </button>
      )}
    </div>
  )
}

function CallStage({ roomElement }: { roomElement: RefObject<HTMLDivElement | null> }) {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  )
  const [pin, setPin] = useState<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const pinSelect = useRef<HTMLSelectElement>(null)
  const unpinButton = useRef<HTMLButtonElement>(null)
  // GridLayout may paginate tiles. The picker uses every track in the room.
  const targets = tracks.flatMap((track) => {
    const key = getPinKey(track)
    return key ? [{ key, track }] : []
  })
  const screens = targets.filter(({ track }) => track.source === Track.Source.ScreenShare)
  const participants = targets.filter(({ track }) => track.source === Track.Source.Camera)
  const pinnedTrack = targets.find(({ key }) => key === pin)?.track
  const pinned = Boolean(pinnedTrack)
  const selfPreview =
    pinnedTrack?.source === Track.Source.Camera
      ? tracks.find((track) => track.source === Track.Source.Camera && track.participant.isLocal)
      : undefined
  const canFullscreen = typeof document !== "undefined" && document.fullscreenEnabled

  useEffect(() => {
    function updateFullscreen() {
      setFullscreen(
        Boolean(roomElement.current && document.fullscreenElement === roomElement.current),
      )
    }
    document.addEventListener("fullscreenchange", updateFullscreen)
    return () => document.removeEventListener("fullscreenchange", updateFullscreen)
  }, [roomElement])

  useEffect(() => {
    if (pinned && document.activeElement !== pinSelect.current) {
      unpinButton.current?.focus({ preventScroll: true })
    }
  }, [pinned])

  useEffect(() => {
    if (!pinned && fullscreen && document.fullscreenElement === roomElement.current) {
      // Return to the grid if the presenter stops sharing or the pinned participant leaves.
      void document.exitFullscreen().catch(() => {})
    }
  }, [fullscreen, pinned, roomElement])

  async function toggleFullscreen() {
    const element = roomElement.current
    if (!element) return
    try {
      if (document.fullscreenElement === element) {
        await document.exitFullscreen()
      } else {
        await element.requestFullscreen()
      }
    } catch {
      toast.error("Couldn’t switch fullscreen mode.")
    }
  }

  function unpin() {
    setPin(null)
    // Restore focus to the tile control once the grid is mounted again.
    if (pin) {
      requestAnimationFrame(() => {
        const tileButton = stageRef.current?.querySelector<HTMLButtonElement>(
          `[data-pin-target="${CSS.escape(pin)}"]`,
        )
        ;(tileButton ?? pinSelect.current)?.focus({ preventScroll: true })
      })
    }
  }

  return (
    <div ref={stageRef} className="board-call-stage">
      {targets.length > 0 && (
        <div className="board-call-view-actions">
          <select
            ref={pinSelect}
            className="board-call-pin-select"
            aria-label="Pin a screen or participant"
            value={pinnedTrack ? (pin ?? "") : ""}
            onChange={(event) => setPin(event.target.value || null)}
          >
            <option value="">{pinnedTrack ? "Grid view" : "Pin a screen or participant"}</option>
            {screens.length > 0 && (
              <optgroup label="Shared screens">
                {screens.map(({ key, track }) => (
                  <option key={key} value={key}>
                    {getPinLabel(track)}
                  </option>
                ))}
              </optgroup>
            )}
            {participants.length > 0 && (
              <optgroup label="Participants">
                {participants.map(({ key, track }) => (
                  <option key={key} value={key}>
                    {getPinLabel(track)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {pinnedTrack && (
            <>
              {canFullscreen && (
                <button
                  type="button"
                  className="board-call-view-button"
                  onClick={() => void toggleFullscreen()}
                >
                  {fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
                  {fullscreen ? "Exit full screen" : "Full screen"}
                </button>
              )}
              <button
                ref={unpinButton}
                type="button"
                className="board-call-view-button"
                onClick={unpin}
              >
                <PinOff aria-hidden="true" /> Unpin
              </button>
            </>
          )}
        </div>
      )}
      {pinnedTrack ? (
        <div className="board-call-tile board-call-pinned" data-pin-source={pinnedTrack.source}>
          <CallVideo track={pinnedTrack} quiet />
          {selfPreview && (
            <div className="board-call-self-preview" role="group" aria-label="Your camera preview">
              <CallVideo track={selfPreview} quiet />
              <span aria-hidden="true">You</span>
            </div>
          )}
        </div>
      ) : (
        <GridLayout tracks={tracks} className="board-call-grid min-h-0 flex-1">
          <CallTile onPin={setPin} />
        </GridLayout>
      )}
    </div>
  )
}

export function CallRoom({
  token,
  serverUrl,
  withCamera,
  onLeave,
}: {
  token: string
  serverUrl: string
  withCamera: boolean
  onLeave: () => void
}) {
  const connected = useRef(false)
  const roomElement = useRef<HTMLDivElement>(null)

  return (
    <LiveKitRoom
      ref={roomElement}
      data-lk-theme="default"
      className="board-call flex h-full w-full flex-col"
      token={token}
      serverUrl={serverUrl}
      connect
      audio
      video={withCamera}
      options={ROOM_OPTIONS}
      onConnected={() => {
        connected.current = true
      }}
      onDisconnected={onLeave}
      onError={(error) => {
        console.error("[call] error", error)
        toast.error("The call hit a problem. If it keeps happening, rejoin.")
        if (!connected.current) onLeave()
      }}
      onMediaDeviceFailure={() =>
        toast.error("Couldn't use your camera or mic. Allow access in your browser's address bar.")
      }
    >
      <CallStage roomElement={roomElement} />
      <CallControls />
      <RoomAudioRenderer />
      <ConnectionStateToast />
    </LiveKitRoom>
  )
}
