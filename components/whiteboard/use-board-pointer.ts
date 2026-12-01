import {
  useState,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
  type RefObject,
} from "react"
import { useHistory, useSelf, useUpdateMyPresence } from "@liveblocks/react/suspense"
import { nanoid } from "nanoid"
import type { Layer } from "@/lib/liveblocks-types"
import { isFromWidgetBody } from "@/lib/utils/widget-events"
import { usePointerFrame } from "@/lib/utils/use-pointer-frame"
import type { IconName } from "../ui-kit"
import { INK, type Item } from "./render-layer"
import { isBoardShape, type BoardShape, type ShapeColor } from "@/lib/board-shapes"
import { DEFAULT_DRAWING_STYLE, type DrawingStyle } from "@/lib/board-drawing"
import {
  canErasePrecisely,
  extendErasure,
  isPointErased,
  PRECISION_ERASER_RADIUS,
  type ErasureCut,
  type EraserMode,
  type EraserPoint,
} from "@/lib/board-eraser"
import { resizeBounds, sameBounds, type ResizeBounds, type ResizeHandle } from "@/lib/board-resize"
import type { canvasOrigin } from "./use-board-camera"

export const textMinWidth = 120
export const textMinHeight = 46
export type ErasureTarget = { bounds: ResizeBounds; cut: ErasureCut }
type PrecisionErasure = {
  t: "precision-erase"
  radius: number
  previous: EraserPoint
  targets: Map<string, ErasureTarget>
}

type Gesture =
  | { t: "pan"; sx: number; sy: number; cx: number; cy: number }
  | { t: "move"; id: string; px: number; py: number; ox: number; oy: number }
  | {
      t: "resize"
      item: Item
      start: { x: number; y: number }
      handle: ResizeHandle
      lastBounds: ResizeBounds
    }
  | { t: "draw"; pts: number[]; style: DrawingStyle }
  | { t: "shape"; x: number; y: number; shape: BoardShape; color: ShapeColor }
  | { t: "place"; x: number; y: number }
  | { t: "erase" }
  | PrecisionErasure

type BoardPointerOptions = {
  ref: RefObject<HTMLElement | null>
  items: Item[]
  cam: typeof canvasOrigin
  setCam: Dispatch<SetStateAction<typeof canvasOrigin>>
  setFocusedWidget: (id: string | null) => void
  insert: (id: string, layer: Layer) => void
  patch: (id: string, layer: Partial<Layer>) => void
  remove: (ids: string[]) => void
  commitErasure: (targets: Map<string, ErasureTarget>) => void
}
export function useBoardPointer({
  ref,
  items,
  cam,
  setCam,
  setFocusedWidget,
  insert,
  patch,
  remove,
  commitErasure,
}: BoardPointerOptions) {
  const update = useUpdateMyPresence()
  const history = useHistory()
  const mySel = useSelf((me) => me.presence.selection)
  const [tool, setTool] = useState<IconName>("cursor")
  const [eraserMode, setEraserMode] = useState<EraserMode>("object")
  const [erasePreview, setErasePreview] = useState<ReadonlyMap<string, ErasureTarget> | null>(null)
  const [shape, setShape] = useState<BoardShape>("rect")
  const [shapeColor, setShapeColor] = useState<ShapeColor>("lavender")
  const [drawing, setDrawing] = useState(DEFAULT_DRAWING_STYLE)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Layer | null>(null)
  const [pen, setPen] = useState<{ points: number[]; style: DrawingStyle } | null>(null)
  const textMeasureRef = useRef<HTMLDivElement>(null)
  const g = useRef<Gesture | null>(null)
  const activePointer = useRef<number | null>(null)
  const space = useRef(false)
  const world = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left - cam.x) / cam.s, y: (e.clientY - r.top - cam.y) / cam.s }
  }
  const hit = (p: EraserPoint, includeErased = false) => {
    const pad = 6 / cam.s
    return [...items]
      .reverse()
      .find(
        (l) =>
          p.x >= l.x - pad &&
          p.x <= l.x + l.w + pad &&
          p.y >= l.y - pad &&
          p.y <= l.y + l.h + pad &&
          (includeErased || !l.erasures?.length || !isPointErased(p, l, l.erasures)),
      )
  }
  const sweep = (gesture: PrecisionErasure, point: EraserPoint) => {
    let changed = false
    for (const item of items) {
      if (!canErasePrecisely(item.kind) || item.w <= 0 || item.h <= 0) continue
      const target = gesture.targets.get(item.id)
      const bounds = target?.bounds ?? item
      const cut = extendErasure(bounds, gesture.radius, gesture.previous, point, target?.cut)
      if (!cut || cut === target?.cut) continue
      gesture.targets.set(item.id, { bounds, cut })
      changed = true
    }
    gesture.previous = point
    if (changed) setErasePreview(new Map(gesture.targets))
  }
  const base = (
    kind: Layer["kind"],
    x: number,
    y: number,
    w: number,
    h: number,
    extra: Partial<Layer> = {},
  ): Layer => ({
    kind,
    x,
    y,
    w,
    h,
    fill: "none",
    createdAt: Date.now(),
    ...extra,
  })
  const selectedShape =
    tool === "cursor"
      ? items.find((item) => item.id === mySel[0] && isBoardShape(item.kind))
      : undefined
  const chooseShapeColor = (color: ShapeColor) => {
    if (selectedShape) patch(selectedShape.id, { shapeColor: color })
    else setShapeColor(color)
  }
  const measureTextHeight = (width: number, text = "") => {
    const measure = textMeasureRef.current
    if (!measure) return textMinHeight
    measure.style.width = `${width}px`
    measure.textContent = text + "\u200b"
    return Math.max(textMinHeight, measure.scrollHeight)
  }
  const shapeAt = (
    start: Extract<Gesture, { t: "shape" }>,
    end: { x: number; y: number },
    final = false,
  ) => {
    const w = Math.abs(end.x - start.x)
    const h = Math.abs(end.y - start.y)
    const style = { shapeColor: start.color }
    if (final && w < 6 && h < 6)
      return base(start.shape, start.x - 70, start.y - 50, 140, 100, style)
    return base(
      start.shape,
      Math.min(start.x, end.x),
      Math.min(start.y, end.y),
      Math.max(12, w),
      Math.max(12, h),
      style,
    )
  }
  // keyboard shortcuts
  useEffect(() => {
    const keys: Record<string, IconName> = {
      v: "cursor",
      p: "pen",
      t: "text",
      r: "shapes",
      n: "link",
      e: "eraser",
    }
    const dn = (e: KeyboardEvent) => {
      if (isFromWidgetBody(e)) return
      if (e.target instanceof Element) {
        if (e.target.closest("input, textarea, select, [contenteditable]")) return
        if (e.code === "Space" && e.target.closest("button")) return
      }
      if (e.code === "Space") {
        space.current = true
        e.preventDefault()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault()
        if (e.shiftKey) history.redo()
        else history.undo()
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (mySel.length) remove([...mySel])
      } else if (!e.ctrlKey && !e.metaKey && keys[e.key.toLowerCase()])
        setTool(keys[e.key.toLowerCase()])
    }
    const upk = (e: KeyboardEvent) => {
      if (e.code === "Space") space.current = false
    }
    window.addEventListener("keydown", dn)
    window.addEventListener("keyup", upk)
    return () => {
      window.removeEventListener("keydown", dn)
      window.removeEventListener("keyup", upk)
    }
  }, [history, remove, mySel])
  const resizeItem =
    tool === "cursor" && mySel.length === 1 && mySel[0] !== editing
      ? items.find((item) => item.id === mySel[0])
      : undefined
  const resizeFrame = resizeItem && {
    width: Math.max(24, resizeItem.w * cam.s),
    height: Math.max(24, resizeItem.h * cam.s),
  }

  const down = (e: React.PointerEvent<HTMLElement>) => {
    if (activePointer.current !== null || (e.button !== 0 && e.button !== 1)) return
    if (isFromWidgetBody(e.nativeEvent)) return
    setFocusedWidget(null)
    pointerFrame.cancel()
    activePointer.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = world(e)
    if (space.current || e.button === 1) {
      g.current = { t: "pan", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y }
      return
    }
    if (tool === "cursor") {
      const handle =
        e.target instanceof HTMLElement
          ? (e.target.dataset.resizeHandle as ResizeHandle | undefined)
          : undefined
      if (resizeItem && handle) {
        history.pause()
        g.current = { t: "resize", item: resizeItem, handle, start: p, lastBounds: resizeItem }
        return
      }
      const h = hit(p)
      if (h) {
        update({ selection: [h.id] })
        history.pause()
        g.current = { t: "move", id: h.id, px: p.x, py: p.y, ox: h.x, oy: h.y }
      } else {
        update({ selection: [] })
        g.current = { t: "pan", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y }
      }
    } else if (tool === "pen") {
      history.pause()
      const points = [p.x, p.y]
      g.current = { t: "draw", pts: [...points], style: drawing }
      setPen({ points, style: drawing })
      update({ pen: points, penStyle: drawing })
    } else if (tool === "shapes") {
      g.current = { t: "shape", x: p.x, y: p.y, shape, color: shapeColor }
    } else if (tool === "text" || tool === "link") {
      g.current = { t: "place", x: p.x, y: p.y }
    } else if (tool === "eraser") {
      if (eraserMode === "precision") {
        const gesture: PrecisionErasure = {
          t: "precision-erase",
          radius: PRECISION_ERASER_RADIUS / cam.s,
          previous: p,
          targets: new Map(),
        }
        g.current = gesture
        if (mySel.length) update({ selection: [] })
        sweep(gesture, p)
      } else {
        g.current = { t: "erase" }
        const h = hit(p, true)
        if (h) remove([h.id])
      }
    }
  }

  const applyMove = (e: { clientX: number; clientY: number }) => {
    const p = world(e)
    update({ cursor: p })
    const s = g.current
    if (!s) return
    if (s.t === "pan")
      setCam((c) => ({ ...c, x: s.cx + e.clientX - s.sx, y: s.cy + e.clientY - s.sy }))
    else if (s.t === "move") patch(s.id, { x: s.ox + p.x - s.px, y: s.oy + p.y - s.py })
    else if (s.t === "resize") {
      const { item, start, handle } = s
      const current = items.find(({ id }) => id === item.id)
      if (!current) return
      if (p.x === start.x && p.y === start.y && sameBounds(item, s.lastBounds)) return
      const isText = item.kind === "text"
      const proportional = item.kind === "image" || item.kind === "path"
      const minSize = isText
        ? { w: textMinWidth, h: textMinHeight }
        : proportional
          ? { w: 8, h: 8 }
          : { w: 30, h: 30 }
      const bounds = resizeBounds(item, handle, p.x - start.x, p.y - start.y, {
        minSize: { w: Math.min(minSize.w, item.w), h: Math.min(minSize.h, item.h) },
        aspectRatio: proportional && item.w > 0 && item.h > 0 ? item.w / item.h : undefined,
        minHeightForWidth: isText ? (width) => measureTextHeight(width, current.text) : undefined,
      })
      if (sameBounds(bounds, s.lastBounds)) return
      s.lastBounds = bounds
      patch(item.id, {
        ...bounds,
        ...(isText ? { textBox: true } : {}),
        ...(item.kind === "path"
          ? {
              pathWidth: item.pathWidth ?? item.w,
              pathHeight: item.pathHeight ?? item.h,
            }
          : {}),
      })
    } else if (s.t === "draw") {
      s.pts.push(p.x, p.y)
      const c = [...s.pts]
      setPen({ points: c, style: s.style })
      update({ pen: c })
    } else if (s.t === "shape") setDraft(shapeAt(s, p))
    else if (s.t === "erase") {
      const h = hit(p, true)
      if (h) remove([h.id])
    } else if (s.t === "precision-erase") sweep(s, p)
  }

  const pointerFrame = usePointerFrame(applyMove)
  const move = (event: React.PointerEvent) => {
    if (activePointer.current !== null && activePointer.current !== event.pointerId) return
    const sample = { clientX: event.clientX, clientY: event.clientY }
    const gesture = g.current?.t
    if (
      gesture === "draw" ||
      gesture === "erase" ||
      gesture === "precision-erase" ||
      gesture === "shape"
    )
      applyMove(sample)
    else pointerFrame.push(sample)
  }

  const finishPointer = (event: React.PointerEvent, canceled = false) => {
    if (activePointer.current !== event.pointerId) return
    const s = g.current
    if (
      !canceled &&
      (s?.t === "pan" || s?.t === "move" || s?.t === "resize" || s?.t === "precision-erase")
    ) {
      pointerFrame.push({ clientX: event.clientX, clientY: event.clientY })
    }
    pointerFrame.flush()
    activePointer.current = null
    g.current = null
    if (!s) return
    if (s.t === "precision-erase") {
      if (!canceled && s.targets.size) commitErasure(s.targets)
      setErasePreview(null)
      return
    }
    if (canceled) {
      if (s.t === "draw") {
        setPen(null)
        update({ pen: null, penStyle: null, cursor: null })
      }
      if (s.t === "shape") setDraft(null)
      if (s.t === "draw" || s.t === "move" || s.t === "resize") history.resume()
      return
    }
    if (s.t === "draw") {
      const end = world(event)
      if (end.x !== s.pts.at(-2) || end.y !== s.pts.at(-1)) s.pts.push(end.x, end.y)
      let minX = s.pts[0],
        maxX = minX
      let minY = s.pts[1],
        maxY = minY
      for (let i = 2; i < s.pts.length; i += 2) {
        minX = Math.min(minX, s.pts[i])
        maxX = Math.max(maxX, s.pts[i])
        minY = Math.min(minY, s.pts[i + 1])
        maxY = Math.max(maxY, s.pts[i + 1])
      }
      const padding = s.style.width / 2
      const x = minX - padding
      const y = minY - padding
      insert(
        nanoid(),
        base("path", x, y, maxX - minX + s.style.width, maxY - minY + s.style.width, {
          fill: s.style.color,
          drawingTool: s.style.tool,
          strokeWidth: s.style.width,
          points: s.pts.map((value, index) => value - (index % 2 ? y : x)),
        }),
      )
      setPen(null)
      update({ pen: null, penStyle: null })
      history.resume()
    } else if (s.t === "shape") {
      const l = shapeAt(s, world(event), true)
      const id = nanoid()
      insert(id, l)
      update({ selection: [id] })
      setDraft(null)
      setTool("cursor")
    } else if (s.t === "place") {
      const id = nanoid()
      if (tool === "text")
        insert(id, base("text", s.x, s.y, 260, 66, { text: "", fill: INK, textBox: true }))
      else insert(id, base("note", s.x - 104, s.y - 76, 208, 152, { text: "", fill: "#f5e5ac" }))
      update({ selection: [id] })
      setEditing(id)
      setTool("cursor")
    } else if (s.t === "move" || s.t === "resize") history.resume()
  }

  const edit = (e: React.MouseEvent) => {
    if (tool === "eraser") return
    const h = hit(world(e))
    if (h && h.kind !== "path") {
      update({ selection: [h.id] })
      if (h.kind !== "image") setEditing(h.id)
    }
  }

  const leave = () => {
    if (activePointer.current === null) {
      pointerFrame.cancel()
      update({ cursor: null })
    }
  }
  return {
    toolbar: {
      tool,
      drawing,
      eraserMode,
      shape,
      shapeColor:
        tool === "shapes"
          ? shapeColor
          : selectedShape
            ? (selectedShape.shapeColor ?? "blue")
            : null,
      onEraserMode: setEraserMode,
      onPick: setTool,
      onDrawing: setDrawing,
      onShape: setShape,
      onShapeColor: chooseShapeColor,
    },
    pointerHandlers: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: finishPointer,
      onPointerCancel: (event: React.PointerEvent) => finishPointer(event, true),
      onLostPointerCapture: (event: React.PointerEvent) => finishPointer(event, true),
      onPointerLeave: leave,
      onDoubleClick: edit,
    },
    erasePreview,
    editing,
    setEditing,
    draft,
    pen,
    textMeasureRef,
    measureTextHeight,
    resizeItem,
    resizeFrame,
  }
}
