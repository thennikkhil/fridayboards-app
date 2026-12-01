"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import { useEffect, useState } from "react"
import type { Item } from "./render-layer"

export function ImageLayer({ item }: { item: Item }) {
  const { fileId, fileName, x, y, w, h } = item
  const [url, setUrl] = useState("")
  const [error, setError] = useState(false)

  useErrorToast(error ? "Couldn’t load the board image." : undefined)

  useEffect(() => {
    if (!fileId) return
    const path = `/api/files/${encodeURIComponent(fileId)}/url`
    let canceled = false
    async function load() {
      try {
        const response = await fetch(path)
        if (!response.ok) throw new Error("Couldn't load the image")
        const { url } = (await response.json()) as { url: string }
        if (!canceled) setUrl(url)
      } catch {
        if (!canceled) setError(true)
      }
    }
    void load()
    return () => {
      canceled = true
    }
  }, [fileId])

  if (url && !error) {
    return (
      <image
        href={url}
        x={x}
        y={y}
        width={w}
        height={h}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={fileName || "Board image"}
        onError={() => setError(true)}
      />
    )
  }
  return (
    <g role="img" aria-label={error || !fileId ? "Image unavailable" : "Loading image"}>
      <rect x={x} y={y} width={w} height={h} fill="#f6f2e9" />
      {error && w >= 100 && h >= 24 && (
        <text
          x={x + w / 2}
          y={y + h / 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fill="#625d53"
          fontSize={12}
        >
          Image unavailable
        </text>
      )}
    </g>
  )
}
