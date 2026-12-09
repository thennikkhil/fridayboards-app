import {
  DisconnectButton,
  MediaDeviceMenu,
  StartMediaButton,
  TrackToggle,
  useConnectionState,
  useLocalParticipant,
  useParticipantAttribute,
  useRoomContext,
} from "@livekit/components-react"
import { ConnectionState, RoomEvent, Track, type RemoteParticipant } from "livekit-client"
import { Check, PhoneOff, Settings2, SlidersHorizontal, SmilePlus } from "lucide-react"
import { useCallback, useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"

import {
  CALL_LOOK_ATTRIBUTE,
  CALL_LOOKS,
  CALL_REACTION_TOPIC,
  CALL_REACTIONS,
  getCallLook,
  parseCallReaction,
  type CallLook,
  type CallReaction,
} from "@/lib/call-options"

type CallPanel = "reactions" | "effects"

export function CallControls() {
  const room = useRoomContext()
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant()
  const connected = useConnectionState() === ConnectionState.Connected
  const look = getCallLook(
    useParticipantAttribute(CALL_LOOK_ATTRIBUTE, { participant: localParticipant }),
  )
  const [panel, setPanel] = useState<CallPanel | null>(null)
  const [savingLook, setSavingLook] = useState(false)
  const [reaction, setReaction] = useState<{ effect: CallReaction; sequence: number } | null>(null)
  const controlsRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const reactionsButton = useRef<HTMLButtonElement>(null)
  const effectsButton = useRef<HTMLButtonElement>(null)
  const reactionTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const sequence = useRef(0)
  const lastSentAt = useRef(-Infinity)
  const panelId = useId()
  const canShareScreen =
    typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia)

  const showReaction = useCallback((effect: CallReaction) => {
    clearTimeout(reactionTimeout.current)
    setReaction({ effect, sequence: ++sequence.current })
    reactionTimeout.current = setTimeout(() => setReaction(null), 2400)
  }, [])

  useEffect(() => {
    function receiveReaction(
      payload: Uint8Array,
      sender?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) {
      if (topic !== CALL_REACTION_TOPIC || !sender) return
      const effect = parseCallReaction(payload)
      if (effect) showReaction(effect)
    }

    room.on(RoomEvent.DataReceived, receiveReaction)
    return () => {
      room.off(RoomEvent.DataReceived, receiveReaction)
      clearTimeout(reactionTimeout.current)
    }
  }, [room, showReaction])

  useEffect(() => {
    if (!panel) return
    panelRef.current?.querySelector("button")?.focus()

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !controlsRef.current?.contains(event.target)) {
        setPanel(null)
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick, true)
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick, true)
  }, [panel])

  function closePanel() {
    ;(panel === "reactions" ? reactionsButton : effectsButton).current?.focus()
    setPanel(null)
  }

  async function sendReaction(effect: CallReaction, eventTime: number) {
    if (!connected || eventTime - lastSentAt.current < 500) return
    lastSentAt.current = eventTime
    closePanel()
    try {
      await localParticipant.publishData(new TextEncoder().encode(effect.id), {
        topic: CALL_REACTION_TOPIC,
        reliable: true,
      })
      if (room.state === ConnectionState.Connected) showReaction(effect)
    } catch {
      toast.error("Couldn’t send the reaction. Try again.")
    }
  }

  async function selectLook(nextLook: CallLook) {
    if (!connected || savingLook || nextLook === look) return
    setSavingLook(true)
    try {
      await localParticipant.setAttributes({ [CALL_LOOK_ATTRIBUTE]: nextLook })
    } catch {
      toast.error("Couldn’t apply the camera effect. Try again.")
    } finally {
      setSavingLook(false)
    }
  }

  return (
    <div
      ref={controlsRef}
      className="board-call-controls"
      onKeyDown={(event) => {
        if (event.key === "Escape" && panel) {
          event.stopPropagation()
          closePanel()
        }
      }}
    >
      <div className="board-call-reaction-area" role="status">
        {reaction && (
          <span className="board-call-reaction" key={reaction.sequence}>
            <span aria-hidden="true">{reaction.effect.emoji}</span>
            <span className="sr-only">{reaction.effect.label} reaction</span>
          </span>
        )}
      </div>
      <StartMediaButton className="board-call-start" />
      <div className="board-call-dock" role="group" aria-label="Call controls">
        <TrackToggle
          type="button"
          className="board-call-button"
          source={Track.Source.Microphone}
          aria-label={isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"}
          title={isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"}
          data-muted={!isMicrophoneEnabled}
        >
          <span>Mic</span>
        </TrackToggle>
        <TrackToggle
          type="button"
          className="board-call-button"
          source={Track.Source.Camera}
          aria-label={isCameraEnabled ? "Turn off camera" : "Turn on camera"}
          title={isCameraEnabled ? "Turn off camera" : "Turn on camera"}
          data-muted={!isCameraEnabled}
        >
          <span>Camera</span>
        </TrackToggle>
        {canShareScreen && (
          <TrackToggle
            type="button"
            className="board-call-button"
            source={Track.Source.ScreenShare}
            captureOptions={{ audio: true, selfBrowserSurface: "include" }}
            aria-label={isScreenShareEnabled ? "Stop sharing screen" : "Share screen"}
            title={isScreenShareEnabled ? "Stop sharing screen" : "Share screen"}
            data-active={isScreenShareEnabled}
          >
            <span>{isScreenShareEnabled ? "Stop share" : "Share"}</span>
          </TrackToggle>
        )}
        <button
          type="button"
          ref={reactionsButton}
          className="board-call-button"
          aria-label="Reactions"
          title="Reactions"
          aria-expanded={panel === "reactions"}
          aria-controls={panel === "reactions" ? panelId : undefined}
          disabled={!connected}
          onClick={() => setPanel(panel === "reactions" ? null : "reactions")}
        >
          <SmilePlus aria-hidden="true" />
          <span>React</span>
        </button>
        <button
          type="button"
          ref={effectsButton}
          className="board-call-button"
          aria-label="Camera effects"
          title="Camera effects"
          aria-expanded={panel === "effects"}
          aria-controls={panel === "effects" ? panelId : undefined}
          data-active={look !== "original"}
          disabled={!connected}
          onClick={() => setPanel(panel === "effects" ? null : "effects")}
        >
          <SlidersHorizontal aria-hidden="true" />
          <span>Effects</span>
        </button>
        <div className="board-call-device-control" onClick={() => setPanel(null)}>
          <MediaDeviceMenu
            type="button"
            className="board-call-button"
            aria-label="Camera and microphone devices"
            title="Camera and microphone devices"
          >
            <Settings2 aria-hidden="true" />
            <span>Devices</span>
          </MediaDeviceMenu>
        </div>
        <DisconnectButton
          type="button"
          className="board-call-button board-call-leave"
          title="Leave call"
          aria-label="Leave call"
        >
          <PhoneOff aria-hidden="true" />
          <span>Leave</span>
        </DisconnectButton>
      </div>
      {panel && (
        <div
          id={panelId}
          ref={panelRef}
          className="board-call-panel"
          role="group"
          aria-label={panel === "reactions" ? "Send a reaction" : "Camera effects"}
        >
          <p className="board-call-panel-title">
            {panel === "reactions" ? "Send a reaction" : "Camera effects"}
          </p>
          {panel === "reactions" ? (
            <div className="board-call-choices board-call-emojis">
              {CALL_REACTIONS.map((effect) => (
                <button
                  key={effect.id}
                  type="button"
                  aria-label={effect.label}
                  title={effect.label}
                  disabled={!connected}
                  onClick={(event) => void sendReaction(effect, event.timeStamp)}
                >
                  {effect.emoji}
                </button>
              ))}
            </div>
          ) : (
            <div className="board-call-choices board-call-looks" aria-busy={savingLook}>
              {CALL_LOOKS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={look === id}
                  aria-disabled={!connected || savingLook}
                  onClick={() => void selectLook(id)}
                >
                  <span className="board-call-look-sample">
                    <span data-look-sample={id} />
                    {look === id && <Check aria-hidden="true" />}
                  </span>
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
