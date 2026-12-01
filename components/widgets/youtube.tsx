"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import Image from "next/image"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowLeft, Link2, LoaderCircle, Play, Search, X } from "lucide-react"
import { nanoid } from "nanoid"
import type { WidgetProps } from "./registry"
import { YouTubePlayer, type YouTubePlayback } from "./youtube-player"

import type { YouTubeResult } from "@/lib/models/types"
type SearchState =
  | { kind: "idle" | "loading" }
  | { kind: "error"; message: string }
  | { kind: "results"; query: string; videos: YouTubeResult[] }

const linkInput =
  /^(?:https?:\/\/|(?:www\.|m\.|music\.)?youtube\.com\/|(?:www\.)?youtube-nocookie\.com\/|youtu\.be\/)/i
const videoIdPattern = /^[\w-]{11}$/

export function parseYouTubeLink(text: string) {
  const input = text.trim()
  if (!linkInput.test(input)) return null
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`)
    const host = url.hostname.replace(/^(?:www\.|m\.|music\.)/, "")
    const [path, pathId] = url.pathname.split("/").filter(Boolean)
    const id =
      host === "youtu.be"
        ? path
        : host === "youtube.com" && path === "watch"
          ? url.searchParams.get("v")
          : (host === "youtube.com" || host === "youtube-nocookie.com") &&
              /^(embed|shorts|live)$/.test(path)
            ? pathId
            : null
    return id && videoIdPattern.test(id) ? id : null
  } catch {
    return null
  }
}

export function YouTube({ data, updateData }: WidgetProps) {
  const playback: YouTubePlayback = {
    videoId: data.videoId ?? "",
    videoTitle: data.videoTitle,
    videoChannel: data.videoChannel,
    isPlaying: data.isPlaying ?? false,
    positionSec: data.positionSec ?? 0,
    updatedAt: data.updatedAt ?? 0,
    by: data.by ?? "",
  }
  const [clientId] = useState(() => nanoid(8))
  const [changing, setChanging] = useState(false)
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState<SearchState>({ kind: "idle" })
  useErrorToast(search.kind === "error" ? search.message : undefined)
  const request = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const text = query.trim()
  const isLink = linkInput.test(text)
  const picking = changing || !playback.videoId

  useEffect(() => () => request.current?.abort(), [])

  function choose(id: string, title = "", channel = "") {
    if (id !== playback.videoId) {
      updateData({
        videoId: id,
        videoTitle: title,
        videoChannel: channel,
        isPlaying: false,
        positionSec: 0,
        updatedAt: Date.now(),
        by: clientId,
      })
    }
    setChanging(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!text || request.current) return
    if (isLink) {
      const id = parseYouTubeLink(text)
      if (id) choose(id)
      else
        setSearch({
          kind: "error",
          message: "Enter a link to a YouTube video, Short, or livestream.",
        })
      return
    }

    const controller = new AbortController()
    request.current = controller
    setSearch({ kind: "loading" })
    try {
      const response = await fetch(`/api/youtube/search?q=${encodeURIComponent(text)}`, {
        signal: controller.signal,
      })
      const body = (await response.json().catch(() => null)) as {
        error?: string
        results?: YouTubeResult[]
      } | null
      if (!response.ok || !body) throw new Error(body?.error ?? "Couldn’t search YouTube.")
      if (!controller.signal.aborted)
        setSearch({ kind: "results", query: text, videos: body.results ?? [] })
    } catch (error: unknown) {
      if (!controller.signal.aborted) {
        setSearch({
          kind: "error",
          message: error instanceof Error ? error.message : "Couldn’t search YouTube.",
        })
      }
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  function clearSearch() {
    request.current?.abort()
    request.current = null
    setSearch({ kind: "idle" })
    setQuery("")
    input.current?.focus()
  }

  return (
    <div className="board-youtube">
      {playback.videoId && (
        <YouTubePlayer
          key={playback.videoId}
          playback={playback}
          clientId={clientId}
          updateData={updateData}
          hidden={picking}
          onChangeVideo={() => setChanging(true)}
        />
      )}
      {picking && (
        <section
          className="board-youtube-picker"
          data-state={search.kind}
          aria-label="Choose a YouTube video"
        >
          {playback.videoId && (
            <button type="button" className="board-youtube-back" onClick={() => setChanging(false)}>
              <ArrowLeft size={14} aria-hidden="true" /> Back to video
            </button>
          )}
          <div className="board-youtube-picker-heading">
            <span className="board-youtube-icon">
              <Play size={19} fill="currentColor" aria-hidden="true" />
            </span>
            <h3>{playback.videoId ? "Choose a new video" : "Add a YouTube video"}</h3>
          </div>
          <form
            className="board-youtube-form"
            onSubmit={submit}
            role="search"
            aria-label="Search for YouTube videos"
          >
            <div className="board-youtube-input">
              {isLink ? (
                <Link2 size={16} aria-hidden="true" />
              ) : (
                <Search size={16} aria-hidden="true" />
              )}
              <input
                ref={input}
                type="text"
                autoFocus={changing}
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                aria-label="Search or paste a YouTube link"
                placeholder="Search or paste a video link"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="board-youtube-clear"
                  aria-label="Clear search"
                  onClick={clearSearch}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="board-youtube-submit"
              disabled={!text || search.kind === "loading"}
            >
              {isLink ? "Add video" : "Search"}
            </button>
          </form>
          {search.kind === "loading" && (
            <p className="board-youtube-status" role="status">
              <LoaderCircle className="board-youtube-spinner" size={15} aria-hidden="true" />{" "}
              Searching YouTube…
            </p>
          )}
          {search.kind === "error" && (
            <p className="board-youtube-status" role="alert">
              {search.message}
            </p>
          )}
          {search.kind === "results" &&
            (search.videos.length > 0 ? (
              <div className="board-youtube-results">
                <p role="status">
                  Results for <strong>{search.query}</strong>
                </p>
                <ul aria-label="Search results">
                  {search.videos.map(({ id, title, thumb, channel }) => (
                    <li key={id}>
                      <button
                        type="button"
                        className="board-youtube-result"
                        onClick={() => choose(id, title, channel)}
                      >
                        <span className="board-youtube-thumb">
                          {thumb ? (
                            <Image
                              unoptimized
                              src={thumb}
                              alt=""
                              width={96}
                              height={54}
                              loading="lazy"
                            />
                          ) : (
                            <Play size={18} aria-hidden="true" />
                          )}
                        </span>
                        <span className="board-youtube-result-text">
                          <strong>{title}</strong>
                          <span>{channel}</span>
                        </span>
                        <Play className="board-youtube-result-play" size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="board-youtube-status" role="status">
                No videos found for “{search.query}”.
              </p>
            ))}
        </section>
      )}
    </div>
  )
}
