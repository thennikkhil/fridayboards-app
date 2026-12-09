import getStroke from "perfect-freehand"
import { memo, useId, useMemo, type CSSProperties } from "react"
import type { Layer } from "@/lib/liveblocks-types"
import { SHAPE_COLORS } from "@/lib/board-shapes"
import { DEFAULT_DRAWING_STYLE, MAX_STROKE_WIDTH, type DrawingTool } from "@/lib/board-drawing"
import type { ErasureCut } from "@/lib/board-eraser"
import { ImageLayer } from "./image-layer"

export type Item = Omit<Layer, "erasures"> & { id: string; erasures?: readonly ErasureCut[] }

export const INK = "#24231f"

export function pathD(flat: number[], width = DEFAULT_DRAWING_STYLE.width, tool?: DrawingTool) {
  const pts: number[][] = []
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]])
  const size = Number.isFinite(width)
    ? Math.min(MAX_STROKE_WIDTH, Math.max(1, width))
    : DEFAULT_DRAWING_STYLE.width
  const s = getStroke(pts, {
    size,
    thinning: tool === "pen" ? 0.15 : tool === "pencil" ? 0.65 : 0.5,
    smoothing: 0.5,
    streamline: tool === "pencil" ? 0.3 : 0.5,
  })
  if (!s.length) return ""
  const d = s.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length]
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
      return acc
    },
    ["M", ...s[0], "Q"] as (string | number)[],
  )
  return d.concat("Z").join(" ")
}

export const lineCount = (t = "") => t.split("\n").length

export const CanvasLayer = memo(function CanvasLayer({
  item,
  editing,
  preview,
}: {
  item: Item
  editing: boolean
  preview?: ErasureCut
}) {
  const maskId = useId()
  const content = useMemo(() => renderLayer(item, editing ? item.id : null), [item, editing])
  const cuts = preview ? [...(item.erasures ?? []), preview] : item.erasures
  if (!cuts?.length) return <g className="board-layer-enter">{content}</g>

  const pad = 4
  const maskBox = {
    x: item.x - pad,
    y: item.y - pad,
    width: item.w + 2 * pad,
    height: item.h + 2 * pad,
  }
  return (
    <g className="board-layer-enter">
      <mask id={maskId} maskUnits="userSpaceOnUse" {...maskBox}>
        <rect {...maskBox} fill="white" />
        {cuts.map(({ width, height, radius, paths }, index) => (
          <path
            key={index}
            d={paths
              .map(([x, y, ...otherPoints]) => `M${x} ${y} L${otherPoints.join(" ")}`)
              .join(" ")}
            transform={`translate(${item.x} ${item.y}) scale(${item.w / width} ${item.h / height})`}
            fill="none"
            stroke="black"
            strokeWidth={2 * radius}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </mask>
      <g mask={`url(#${maskId})`}>{content}</g>
    </g>
  )
})

export function renderLayer(l: Omit<Item, "erasures">, hide: string | null = null) {
  if (l.kind === "image") return <ImageLayer key={`${l.id}:${l.fileId}`} item={l} />
  const hidden = hide === l.id // text is being edited in the overlay
  if (l.kind === "path")
    return (
      <path
        key={l.id}
        d={pathD(l.points ?? [], l.strokeWidth, l.drawingTool)}
        transform={`translate(${l.x} ${l.y}) scale(${l.pathWidth ? l.w / l.pathWidth : 1} ${l.pathHeight ? l.h / l.pathHeight : 1})`}
        fill={l.fill}
        opacity={l.drawingTool === "pencil" ? 0.68 : 1}
      />
    )
  if (l.kind === "text" && l.textBox) {
    const radius = Math.min(9, l.w / 4, l.h / 4)
    return (
      <g key={l.id}>
        <rect
          className="board-text-shadow"
          x={l.x}
          y={l.y + 2}
          width={l.w}
          height={l.h}
          rx={radius}
        />
        <rect className="board-text-paper" x={l.x} y={l.y} width={l.w} height={l.h} rx={radius} />
        <foreignObject x={l.x} y={l.y} width={l.w} height={l.h}>
          <div className="board-text-type board-text-content">{!hidden && l.text}</div>
        </foreignObject>
      </g>
    )
  }
  if (l.kind === "text")
    return (
      <text
        key={l.id}
        x={l.x}
        y={l.y}
        fontSize={24}
        fontFamily="DM Sans, sans-serif"
        fill={INK}
        dominantBaseline="hanging"
      >
        {!hidden &&
          (l.text ?? "").split("\n").map((line, i) => (
            <tspan key={i} x={l.x} dy={i ? 30 : 0}>
              {line}
            </tspan>
          ))}
      </text>
    )
  if (l.kind === "note") {
    const radius = Math.min(8, l.w / 4, l.h / 4)
    const fold = Math.min(14, l.w / 5, l.h / 5)
    const right = l.x + l.w
    const bottom = l.y + l.h
    return (
      <g key={l.id} style={{ "--sticky-paper": l.fill } as CSSProperties}>
        <rect
          className="board-sticky-shadow"
          x={l.x + 1}
          y={l.y + 3}
          width={l.w}
          height={l.h}
          rx={radius}
        />
        <rect className="board-sticky-paper" x={l.x} y={l.y} width={l.w} height={l.h} rx={radius} />
        <path className="board-sticky-fold" d={`M${right - fold} ${bottom} v-${fold} h${fold} Z`} />
        <foreignObject x={l.x} y={l.y} width={l.w} height={l.h}>
          <div className="board-sticky-text board-sticky-content">
            {!hidden && (l.text || <span>Double-click to edit</span>)}
          </div>
        </foreignObject>
      </g>
    )
  }
  const palette = SHAPE_COLORS[l.shapeColor ?? "blue"] ?? SHAPE_COLORS.blue
  const sp = {
    fill: palette.fill,
    stroke: palette.stroke,
    strokeWidth: 2,
    strokeLinejoin: "round" as const,
  }
  const ry = Math.min(24, l.h * 0.18)
  return (
    <g key={l.id}>
      {l.kind === "rect" && (
        <rect
          x={l.x}
          y={l.y}
          width={l.w}
          height={l.h}
          rx={Math.min(10, l.w / 4, l.h / 4)}
          {...sp}
        />
      )}
      {l.kind === "ellipse" && (
        <ellipse cx={l.x + l.w / 2} cy={l.y + l.h / 2} rx={l.w / 2} ry={l.h / 2} {...sp} />
      )}
      {l.kind === "triangle" && (
        <polygon
          points={`${l.x + l.w / 2},${l.y} ${l.x + l.w},${l.y + l.h} ${l.x},${l.y + l.h}`}
          {...sp}
        />
      )}
      {l.kind === "cylinder" && (
        <g {...sp}>
          <path
            d={`M${l.x},${l.y + ry} L${l.x},${l.y + l.h - ry} A${l.w / 2},${ry} 0 0 0 ${l.x + l.w},${l.y + l.h - ry} L${l.x + l.w},${l.y + ry}`}
          />
          <ellipse cx={l.x + l.w / 2} cy={l.y + ry} rx={l.w / 2} ry={ry} />
        </g>
      )}
      {l.text && !hidden && (
        <foreignObject x={l.x} y={l.y} width={l.w} height={l.h} style={{ pointerEvents: "none" }}>
          <div
            style={{
              width: "100%",
              height: "100%",
              boxSizing: "border-box",
              padding: "0 12%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              font: "500 18px DM Sans, sans-serif",
              color: INK,
              whiteSpace: "pre-wrap",
              overflow: "hidden",
            }}
          >
            {l.text}
          </div>
        </foreignObject>
      )}
    </g>
  )
}
