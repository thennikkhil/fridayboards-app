"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import { useLatest } from "@/lib/utils/use-latest"
import { useEffect, useRef, useState } from "react"
import { ArrowLeftRight, ExternalLink, LoaderCircle, Play } from "lucide-react"
import type { WidgetProps } from "./registry"

export type YouTubePlayback = {
  videoId: string
  videoTitle?: string
  videoChannel?: string
  isPlaying: boolean
  positionSec: number
  updatedAt: number
  by: string
}

type Player = {
  destroy(): void
  getCurrentTime(): number
  getPlayerState(): number
  getVideoData?(): { video_id?: string }
  loadVideoById(id: string, offset: number): void
  cueVideoById(id: string, offset: number): void
  seekTo(offset: number, allowSeekAhead: boolean): void
  playVideo(): void
  pauseVideo(): void
}

type PlayerConstructor = new (
  host: HTMLElement,
  options: {
    videoId: string
    width: string
    height: string
    playerVars: { playsinline: number; rel: number; origin: string }
    events: {
      onReady: (event: { target: Player }) => void
      onStateChange: (event: { target: Player; data: number }) => void
      onError: (event: { data: number }) => void
    }
  },
) => Player

let apiPromise: Promise<PlayerConstructor> | null = null

function loadApi() {
  const host = window as Window & {
    YT?: { Player?: PlayerConstructor }
    onYouTubeIframeAPIReady?: () => void
  }
  if (host.YT?.Player) return Promise.resolve(host.YT.Player)
  return (apiPromise ??= new Promise<PlayerConstructor>((resolve, reject) => {
    const script = document.createElement("script")
    const previous = host.onYouTubeIframeAPIReady
    const timer = window.setTimeout(() => finish(), 12_000)
    function finish(Player?: PlayerConstructor) {
      window.clearTimeout(timer)
      script.onerror = null
      if (host.onYouTubeIframeAPIReady === ready) host.onYouTubeIframeAPIReady = previous
      if (Player) resolve(Player)
      else {
        script.remove()
        reject(new Error("YouTube couldn’t load. Check your connection and try again."))
      }
    }
    function ready() {
      finish(host.YT?.Player)
      previous?.()
    }
    host.onYouTubeIframeAPIReady = ready
    script.src = "https://www.youtube.com/iframe_api"
    script.onerror = () => finish()
    document.head.appendChild(script)
  }).catch((error) => {
    apiPromise = null
    throw error
  }))
}

export function YouTubePlayer({
  playback,
  clientId,
  updateData,
  hidden,
  onChangeVideo,
}: {
  playback: YouTubePlayback
  clientId: string
  updateData: WidgetProps["updateData"]
  hidden: boolean
  onChangeVideo: () => void
}) {
  const { videoId, videoTitle, videoChannel, isPlaying, positionSec, updatedAt, by } = playback
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  useErrorToast(error)
  const [attempt, setAttempt] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Player | null>(null)
  const firstSync = useRef(true)
  const quietUntil = useRef(0)
  const refs = useLatest({ updateData, playback })

  useEffect(() => {
    const container = box.current
    if (!container) return
    let disposed = false
    let player: Player | undefined
    let timer: number | undefined
    firstSync.current = true
    quietUntil.current = 0

    loadApi()
      .then((Player) => {
        if (disposed) return
        const mount = document.createElement("div")
        container.appendChild(mount)
        timer = window.setTimeout(() => setError("The video took too long to load."), 15_000)
        player = new Player(mount, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, origin: location.origin },
          events: {
            onReady: ({ target }) => {
              if (disposed) return
              window.clearTimeout(timer)
              playerRef.current = target
              setError("")
              setReady(true)
            },
            onStateChange: ({ target, data }) => {
              if (
                disposed ||
                Date.now() < quietUntil.current ||
                (data !== 1 && data !== 2 && data !== 0)
              )
                return
              refs.current.updateData({
                isPlaying: data === 1,
                positionSec: target.getCurrentTime(),
                updatedAt: Date.now(),
                by: clientId,
              })
            },
            onError: ({ data }) => {
              if (disposed) return
              window.clearTimeout(timer)
              setReady(false)
              setError(
                data === 101 || data === 150
                  ? "This video can only be watched on YouTube."
                  : "YouTube couldn’t play this video.",
              )
            },
          },
        })
      })
      .catch((failure) => {
        window.clearTimeout(timer)
        if (!disposed)
          setError(failure instanceof Error ? failure.message : "YouTube couldn’t load.")
      })

    return () => {
      disposed = true
      window.clearTimeout(timer)
      playerRef.current = null
      try {
        player?.destroy()
      } catch {
        /* The iframe may already be gone. */
      }
      container.replaceChildren()
    }
  }, [attempt, clientId, videoId, refs])

  useEffect(() => {
    const player = playerRef.current
    if (!ready || !player) return
    const restoring = firstSync.current
    firstSync.current = false
    if (by === clientId && (!restoring || (!isPlaying && positionSec === 0))) return
    quietUntil.current = Date.now() + 2500
    const expected = Math.max(
      0,
      isPlaying ? positionSec + (Date.now() - updatedAt) / 1000 : positionSec,
    )
    const loadedId = player.getVideoData?.().video_id
    if (loadedId && loadedId !== videoId) {
      if (isPlaying) player.loadVideoById(videoId, expected)
      else player.cueVideoById(videoId, expected)
      return
    }
    if (Math.abs(player.getCurrentTime() - expected) > (isPlaying ? 1.5 : 0.5))
      player.seekTo(expected, true)
    if (isPlaying) player.playVideo()
    else player.pauseVideo()
  }, [ready, videoId, isPlaying, positionSec, updatedAt, by, clientId])

  useEffect(() => {
    if (!ready) return
    const timer = window.setInterval(() => {
      const player = playerRef.current
      const { playback: current, updateData } = refs.current
      if (
        !player ||
        Date.now() < quietUntil.current ||
        current.isPlaying ||
        player.getPlayerState() !== 2
      )
        return
      const currentTime = player.getCurrentTime()
      if (Math.abs(currentTime - current.positionSec) > 1) {
        updateData({
          isPlaying: false,
          positionSec: currentTime,
          updatedAt: Date.now(),
          by: clientId,
        })
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [ready, clientId, refs])

  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`

  return (
    <section className="board-youtube-playback" hidden={hidden} aria-label="YouTube player">
      <div className="board-youtube-player-bar">
        <span className="board-youtube-icon">
          <Play size={13} fill="currentColor" aria-hidden="true" />
        </span>
        <div className="board-youtube-video-info">
          <strong title={videoTitle}>{videoTitle || "YouTube video"}</strong>
          {videoChannel && <span>{videoChannel}</span>}
        </div>
        <button type="button" className="board-youtube-change" onClick={onChangeVideo}>
          <ArrowLeftRight size={14} aria-hidden="true" /> Change video
        </button>
        <a
          className="board-youtube-external"
          href={watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open on YouTube in a new tab"
          title="Open on YouTube"
        >
          <ExternalLink size={15} aria-hidden="true" />
        </a>
      </div>
      <div className="board-youtube-stage">
        <div className="board-youtube-embed" ref={box} />
        {error && (
          <div className="board-youtube-player-message">
            <p role="alert">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError("")
                setReady(false)
                setAttempt((count) => count + 1)
              }}
            >
              Try again
            </button>
          </div>
        )}
        {!ready && !error && (
          <div className="board-youtube-player-message" role="status">
            <LoaderCircle className="board-youtube-spinner" size={19} aria-hidden="true" /> Loading
            video…
          </div>
        )}
      </div>
    </section>
  )
}
