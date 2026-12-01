"use client"
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { LiveList, LiveMap, LiveObject, type LsonObject } from "@liveblocks/client"
import {
  LiveblocksProvider,
  RoomProvider,
  ClientSideSuspense,
  useStorage,
  useMutation,
  useOthers,
  useUpdateMyPresence,
  useSelf,
  useHistory,
  useCanUndo,
  useCanRedo,
} from "@liveblocks/react/suspense"
import { nanoid } from "nanoid"
import { ArrowLeft, Focus } from "lucide-react"
import { toast } from "sonner"
import { renameBoard } from "@/app/actions"
import { BoardShare } from "./board-share"
import type { Layer, WidgetLayer } from "@/lib/liveblocks-types"
import { isFromWidgetBody } from "@/lib/utils/widget-events"
import { usePointerFrame } from "@/lib/utils/use-pointer-frame"
import { CanvasUploadDialog, type UploadKind } from "./widgets/canvas-upload-dialog"
import { useCanvasMedia } from "./widgets/use-canvas-media"
import { WIDGETS, type WSnap, type WidgetData } from "./widgets/registry"
import { WidgetShell } from "./widgets/widget-shell"
import { Icon, type IconName } from "./ui-kit"
import { BoardToolbar } from "./whiteboard/board-toolbar"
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
import {
  resizeBounds,
  sameBounds,
  widgetHeaderHeight,
  type ResizeBounds,
  type ResizeHandle,
} from "@/lib/board-resize"
import { ResizeHandles } from "./whiteboard/resize-handles"

type Props = {
  board: { id: string; title: string }
  user: { id: string; name: string }
  canShare: boolean
}
import {
  CanvasLayer,
  INK,
  lineCount,
  pathD,
  renderLayer,
  type Item,
} from "./whiteboard/render-layer"

const HINTS: Record<string, string> = {
  cursor:
    "Click to select, drag to move. Drag an edge or corner to resize. Scroll to pan, Ctrl+scroll to zoom.",
  pen: "Choose Pen or Pencil, then set a color and width.",
  text: "Click to add a text box. Select it and drag an edge or corner to resize.",
  shapes: "Choose a shape and color, then drag on the canvas.",
  link: "Click to drop a sticky note and type straight away. Double-click to edit it later.",
  eraser: "Drag over anything to erase it.",
}

export function Whiteboard(props: Props) {
  const { id } = props.board
  useEffect(() => {
    const controller = new AbortController()
    let checking = false
    async function checkSpace() {
      if (checking || document.hidden) return
      checking = true
      try {
        const response = await fetch(`/api/boards/${id}/space-status`, {
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        if (response.status === 404) {
          window.location.replace("/dashboard")
        }
      } catch {
        // Retry temporary network failures on the next check.
      } finally {
        checking = false
      }
    }
    const timer = window.setInterval(checkSpace, 20_000)
    document.addEventListener("visibilitychange", checkSpace)
    void checkSpace()
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", checkSpace)
    }
  }, [id])
  return (
    <LiveblocksProvider authEndpoint="/api/liveblocks-auth">
      <RoomProvider
        id={props.board.id}
        initialPresence={{ cursor: null, pen: null, penStyle: null, selection: [] }}
        initialStorage={{
          layers: new LiveMap<string, LiveObject<Layer>>(),
          widgets: new LiveMap<string, LiveObject<WidgetLayer>>(),
        }}
      >
        <ClientSideSuspense fallback={<div className="whiteboard" />}>
          <Board {...props} />
        </ClientSideSuspense>
      </RoomProvider>
    </LiveblocksProvider>
  )
}

type ErasureTarget = { bounds: ResizeBounds; cut: ErasureCut }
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

const canvasOrigin = { x: 0, y: 0, s: 1 }
const legacyImageHeaderHeight = 36
const textMinWidth = 120
const textMinHeight = 46
type RemovalMark = Pick<Item, "id" | "x" | "y" | "w" | "h">

function Board({ board, user, canShare }: Props) {
  const router = useRouter()
  const go = (_: string) => router.push("/dashboard")
  const [, startT] = useTransition()
  const [tool, setTool] = useState<IconName>("cursor")
  const [eraserMode, setEraserMode] = useState<EraserMode>("object")
  const [erasePreview, setErasePreview] = useState<ReadonlyMap<string, ErasureTarget> | null>(null)
  const [shape, setShape] = useState<BoardShape>("rect")
  const [shapeColor, setShapeColor] = useState<ShapeColor>("lavender")
  const [drawing, setDrawing] = useState(DEFAULT_DRAWING_STYLE)
  const [editing, setEditing] = useState<string | null>(null)
  const [title, setTitle] = useState(board.title)
  const [cam, setCam] = useState(canvasOrigin)
  const [removalMarks, setRemovalMarks] = useState<RemovalMark[]>([])
  const [draft, setDraft] = useState<Layer | null>(null)
  const [pen, setPen] = useState<{ points: number[]; style: DrawingStyle } | null>(null)
  const [goingHome, setGoingHome] = useState(false)
  const [titleSaved, setTitleSaved] = useState(true)
  const ref = useRef<HTMLElement>(null)
  const textMeasureRef = useRef<HTMLDivElement>(null)
  const [uploadKind, setUploadKind] = useState<UploadKind | null>(null)
  const g = useRef<Gesture | null>(null)
  const activePointer = useRef<number | null>(null)
  const space = useRef(false)

  const history = useHistory()
  const canUndo = useCanUndo()
  const canRedo = useCanRedo()
  const update = useUpdateMyPresence()
  const me = useSelf((m) => m.info)
  const mySel = useSelf((m) => m.presence.selection)
  const others = useOthers()
  const people = [user.name, ...others.map((o) => o.info.name)]

  // const map = useStorage((r) => r.layers) as unknown as ReadonlyMap<string, Layer>;

  const layers = useStorage((root) => root.layers)

  const [focusedWidget, setFocusedWidget] = useState<string | null>(null)
  const wmap = useStorage((r) => r.widgets) as unknown as
    ReadonlyMap<string, Omit<WSnap, "id">> | undefined
  const widgets: WSnap[] = useMemo(() => {
    if (!wmap) return []
    const entries: [string, Omit<WSnap, "id">][] =
      wmap instanceof Map ? Array.from(wmap.entries()) : Object.entries(wmap as object)
    return entries.map(([id, w]) => ({ id, ...w }))
  }, [wmap])
  // Raise widgets with CSS without moving a captured pointer's DOM node.
  const widgetStack = useMemo(
    () =>
      new Map([...widgets].sort((a, b) => a.z - b.z).map((widget, index) => [widget.id, index])),
    [widgets],
  )
  const items: Item[] = useMemo(() => {
    const layersOnCanvas: Item[] = Object.entries(layers ?? {}).map(
      ([id, layer]) =>
        ({
          ...layer,
          id,
          ...(layer.points ? { points: [...layer.points] } : {}),
        }) as Item,
    )
    // Older boards saved images as widgets. Display their image area as an ordinary layer.
    for (const widget of widgets) {
      if (widget.widgetType !== "image" || typeof widget.data.fileId !== "string") continue
      layersOnCanvas.push({
        id: widget.id,
        kind: "image",
        x: widget.x,
        y: widget.y + legacyImageHeaderHeight,
        w: widget.w,
        h: Math.max(1, widget.h - legacyImageHeaderHeight),
        fill: "none",
        fileId: widget.data.fileId,
        fileName: widget.title,
        createdAt: widget.z,
      })
    }
    return layersOnCanvas.sort((a, b) => a.createdAt - b.createdAt)
  }, [layers, widgets])
  const itemsRef = useRef(items)
  itemsRef.current = items

  const insertWidget = useMutation(
    ({ storage }, id: string, w: Omit<WidgetLayer, "data">, data: LsonObject) => {
      let m = storage.get("widgets")
      if (!m) {
        m = new LiveMap<string, LiveObject<WidgetLayer>>()
        storage.set("widgets", m)
      }
      m.set(id, new LiveObject<WidgetLayer>({ ...w, data: new LiveObject(data) }))
    },
    [],
  )
  const patchWidget = useMutation(
    ({ storage }, id: string, p: Partial<Omit<WidgetLayer, "data">>) => {
      storage.get("widgets")?.get(id)?.update(p)
    },
    [],
  )
  const updateWidgetData = useMutation(({ storage }, id: string, p: WidgetData) => {
    storage.get("widgets")?.get(id)?.get("data").update(p)
  }, [])
  const removeWidget = useMutation(({ storage }, id: string) => {
    storage.get("widgets")?.delete(id)
  }, [])
  const gesture = (on: boolean) => (on ? history.pause() : history.resume())
  const addWidget = (type: string) => {
    const def = WIDGETS[type]
    const r = ref.current!.getBoundingClientRect()
    const x = (r.width / 2 - cam.x) / cam.s - def.defaultSize.w / 2
    const y = (r.height / 2 - cam.y) / cam.s - def.defaultSize.h / 2
    const id = nanoid()
    insertWidget(
      id,
      {
        widgetType: type,
        x,
        y,
        w: def.defaultSize.w,
        h: def.defaultSize.h,
        title: def.name,
        isCollapsed: false,
        isLocked: false,
        createdBy: user.name,
        z: Date.now(),
      },
      def.initialData(),
    )
    setFocusedWidget(id)
    setTool("cursor")
  }
  const duplicateWidget = (w: WSnap) => {
    const id = nanoid()
    insertWidget(
      id,
      {
        widgetType: w.widgetType,
        x: w.x + 30,
        y: w.y + 30,
        w: w.w,
        h: w.h,
        title: w.title,
        isCollapsed: false,
        isLocked: false,
        createdBy: user.name,
        z: Date.now(),
      },
      { ...w.data },
    )
  }

  const insert = useMutation(({ storage }, id: string, l: Layer) => {
    storage
      .get("layers")
      .set(
        id,
        new LiveObject(
          canErasePrecisely(l.kind) ? { ...l, erasures: new LiveList<ErasureCut>([]) } : l,
        ),
      )
  }, [])
  const commitErasure = useMutation(({ storage }, targets: Map<string, ErasureTarget>) => {
    const layers = storage.get("layers")
    for (const [id, { cut }] of targets) {
      const layer = layers.get(id)
      if (!layer) continue
      const cuts = layer.get("erasures")
      if (cuts) cuts.push(cut)
      else layer.set("erasures", new LiveList([cut]))
    }
  }, [])
  const patch = useMutation(({ storage }, id: string, p: Partial<Layer>) => {
    const layer = storage.get("layers").get(id)
    if (layer) {
      layer.update(p)
      return
    }
    const widget = storage.get("widgets")?.get(id)
    if (widget?.get("widgetType") !== "image") return
    const { x, y, w, h } = p
    widget.update({
      ...(x !== undefined ? { x } : {}),
      ...(y !== undefined ? { y: y - legacyImageHeaderHeight } : {}),
      ...(w !== undefined ? { w } : {}),
      ...(h !== undefined ? { h: h + legacyImageHeaderHeight } : {}),
    })
  }, [])
  const removeLayers = useMutation(({ storage, setMyPresence }, ids: string[]) => {
    const layers = storage.get("layers")
    const widgets = storage.get("widgets")
    for (const id of ids) {
      if (layers.has(id)) layers.delete(id)
      else if (widgets?.get(id)?.get("widgetType") === "image") widgets.delete(id)
    }
    setMyPresence({ selection: [] })
  }, [])

  const showRemoval = useCallback((marks: RemovalMark[]) => {
    if (!marks.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    setRemovalMarks((current) => [
      ...current.filter((mark) => !marks.some(({ id }) => id === mark.id)),
      ...marks,
    ])
  }, [])
  const remove = useCallback(
    (ids: string[]) => {
      const marks = itemsRef.current.filter(({ id }) => ids.includes(id))
      removeLayers(ids)
      showRemoval(marks)
    },
    [removeLayers, showRemoval],
  )

  const media = useCanvasMedia({
    canvasRef: ref,
    camera: cam,
    boardId: board.id,
    userId: user.id,
    onImage: (image, at) => {
      const id = nanoid()
      insert(id, {
        kind: "image",
        x: at.x - image.w / 2,
        y: at.y - image.h / 2,
        w: image.w,
        h: image.h,
        fill: "none",
        fileId: image.fileId,
        fileName: image.fileName,
        createdAt: Date.now(),
      })
      update({ selection: [id] })
      setTool("cursor")
    },
  })

  const saveTitle = () => {
    const t = title.trim()
    if (!t) return setTitle(board.title)
    if (t !== board.title)
      startT(async () => {
        setTitleSaved(false)
        try {
          await renameBoard(board.id, t)
          setTitleSaved(true)
        } catch {
          setTitle(board.title)
          setTitleSaved(true)
          toast.error("Couldn't save the board title. Please try again.")
        }
      })
  }
  const world = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left - cam.x) / cam.s, y: (e.clientY - r.top - cam.y) / cam.s }
  }
  const hit = (p: EraserPoint, includeErased = false) => {
    const pad = 6 / cam.s
    return [...itemsRef.current]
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
    for (const item of itemsRef.current) {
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
  const zoomAt = (px: number, py: number, f: number) =>
    setCam((c) => {
      const s = Math.min(4, Math.max(0.25, c.s * f))
      return { s, x: px - ((px - c.x) * s) / c.s, y: py - ((py - c.y) * s) / c.s }
    })
  const zoomBy = (f: number) => {
    const r = ref.current!.getBoundingClientRect()
    zoomAt(r.width / 2, r.height / 2, f)
  }
  const fit = () => {
    const ls = [...itemsRef.current, ...widgets.filter((widget) => widget.widgetType !== "image")]
    const canvas = ref.current!
    const r = canvas.getBoundingClientRect()
    if (!ls.length) return setCam(canvasOrigin)
    const toolbar = canvas.parentElement?.querySelector(".board-toolbar")?.getBoundingClientRect()
    const leftInset = toolbar ? Math.min(r.width / 2, Math.max(0, toolbar.right - r.left + 12)) : 0
    const availableWidth = r.width - leftInset
    const x0 = Math.min(...ls.map((l) => l.x)),
      y0 = Math.min(...ls.map((l) => l.y))
    const x1 = Math.max(...ls.map((l) => l.x + l.w)),
      y1 = Math.max(...ls.map((l) => l.y + l.h))
    const s = Math.min(
      2,
      Math.max(0.25, Math.min(availableWidth / (x1 - x0 + 160), r.height / (y1 - y0 + 160))),
    )
    setCam({
      s,
      x: leftInset + availableWidth / 2 - ((x0 + x1) / 2) * s,
      y: r.height / 2 - ((y0 + y1) / 2) * s,
    })
  }

  // wheel: pan, ctrl/cmd+wheel (and trackpad pinch) zoom — native listener so preventDefault works
  useEffect(() => {
    const el = ref.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect()
        zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01))
      } else setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }))
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [])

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
        e.shiftKey ? history.redo() : history.undo()
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (mySelRef.current.length) remove(mySelRef.current)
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
  }, [history, remove])
  useEffect(() => {
    const { documentElement: h, body: b } = document
    const prev = [h.style.overflow, b.style.overflow]
    h.style.overflow = b.style.overflow = "hidden"
    return () => {
      h.style.overflow = prev[0]
      b.style.overflow = prev[1]
    }
  }, [])
  const mySelRef = useRef<string[]>([])
  mySelRef.current = mySel as string[]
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
        if (mySelRef.current.length) update({ selection: [] })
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
      const current = itemsRef.current.find(({ id }) => id === item.id)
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

  const finishPointer = (event: React.PointerEvent, cancelled = false) => {
    if (activePointer.current !== event.pointerId) return
    const s = g.current
    if (
      !cancelled &&
      (s?.t === "pan" || s?.t === "move" || s?.t === "resize" || s?.t === "precision-erase")
    ) {
      pointerFrame.push({ clientX: event.clientX, clientY: event.clientY })
    }
    pointerFrame.flush()
    activePointer.current = null
    g.current = null
    if (!s) return
    if (s.t === "precision-erase") {
      if (!cancelled && s.targets.size) commitErasure(s.targets)
      setErasePreview(null)
      return
    }
    if (cancelled) {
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

  const outline = (id: string, color: string, key: string, mine = false) => {
    const l = itemsRef.current.find((i) => i.id === id)
    if (!l) return null
    const pad = mine ? 0 : 4
    return (
      <g key={key}>
        <rect
          x={l.x - pad}
          y={l.y - pad}
          width={l.w + pad * 2}
          height={l.h + pad * 2}
          fill="none"
          stroke={color}
          strokeWidth={2 / cam.s}
          strokeDasharray={mine && !l.textBox ? `${6 / cam.s}` : undefined}
          rx={6}
        />
      </g>
    )
  }

  return (
    <div
      className={`whiteboard tool-${tool}`}
      data-drawing-tool={drawing.tool}
      data-eraser-mode={eraserMode}
    >
      <header className="board-topbar">
        <button
          className="board-home"
          onClick={() => {
            setGoingHome(true)
            router.push("/dashboard")
          }}
          disabled={goingHome}
          title="Back to dashboard"
          aria-label="Back to dashboard"
        >
          {goingHome ? (
            <span
              style={{
                display: "inline-block",
                width: 12,
                height: 12,
                border: "2px solid currentColor",
                borderTopColor: "transparent",
                borderRadius: "50%",
                animation: "spin .7s linear infinite",
              }}
            />
          ) : (
            <ArrowLeft size={17} aria-hidden="true" />
          )}
          <span className="board-home-label">Dashboard</span>
        </button>
        <div className="board-title">
          <input
            aria-label="Board name"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              setTitleSaved(false)
            }}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <span>{titleSaved ? "Saved just now" : "Saving…"}</span>
        </div>
        <div className="board-presence">
          <div className="mini-avatars">
            {people.map((p, i) => (
              <i className={`av a${(i % 4) + 1}`} key={i} title={p}>
                {p[0]?.toUpperCase()}
              </i>
            ))}
          </div>
          <span>{people.length} here</span>
          {canShare && <BoardShare key={board.id} boardId={board.id} />}
        </div>
      </header>
      <BoardToolbar
        tool={tool}
        drawing={drawing}
        eraserMode={eraserMode}
        onEraserMode={setEraserMode}
        shape={shape}
        shapeColor={
          tool === "shapes"
            ? shapeColor
            : selectedShape
              ? (selectedShape.shapeColor ?? "blue")
              : null
        }
        onPick={setTool}
        onDrawing={setDrawing}
        onShape={setShape}
        onShapeColor={chooseShapeColor}
        onImage={() => setUploadKind("image")}
        onWidget={addWidget}
        onPdf={() => setUploadKind("pdf")}
      />
      {uploadKind && (
        <CanvasUploadDialog
          kind={uploadKind}
          onClose={() => setUploadKind(null)}
          onUpload={(file, index) => media.uploadAtCenter(uploadKind, file, index)}
        />
      )}
      <main
        className="canvas"
        ref={ref}
        style={{
          touchAction: "none",
          backgroundPosition: `${cam.x}px ${cam.y}px`,
          backgroundSize: `${22 * cam.s}px ${22 * cam.s}px`,
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finishPointer}
        onPointerCancel={(event) => finishPointer(event, true)}
        onLostPointerCapture={(event) => finishPointer(event, true)}
        onPointerLeave={() => {
          if (activePointer.current === null) {
            pointerFrame.cancel()
            update({ cursor: null })
          }
        }}
        onDoubleClick={edit}
        onDragOver={media.onDragOver}
        onDragLeave={media.onDragLeave}
        onDrop={(event) => void media.onDrop(event)}
      >
        <div
          ref={textMeasureRef}
          className="board-text-type board-text-measure"
          aria-hidden="true"
        />
        {media.isOver && (
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              zIndex: 20,
              padding: "0.5rem 0.9rem",
              borderRadius: 999,
              background: "rgba(36, 35, 31, 0.86)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 600,
              letterSpacing: 0.2,
              pointerEvents: "none",
            }}
          >
            Drop an image or PDF to add it
          </div>
        )}
        <svg
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
          }}
        >
          <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.s})`}>
            {items.map((l) => (
              <CanvasLayer
                key={l.id}
                item={l}
                editing={editing === l.id}
                preview={erasePreview?.get(l.id)?.cut}
              />
            ))}
            {draft && renderLayer({ ...draft, id: "draft" })}
            {pen && (
              <path
                d={pathD(pen.points, pen.style.width, pen.style.tool)}
                fill={pen.style.color}
                opacity={pen.style.tool === "pencil" ? 0.68 : 1}
              />
            )}
            {others.map(
              (o) =>
                o.presence.pen && (
                  <path
                    key={o.connectionId}
                    d={pathD(o.presence.pen, o.presence.penStyle?.width, o.presence.penStyle?.tool)}
                    fill={o.presence.penStyle?.color ?? o.info.color}
                    opacity={o.presence.penStyle?.tool === "pencil" ? 0.68 : 1}
                  />
                ),
            )}
            {others.flatMap((o) =>
              o.presence.selection.map((id) => outline(id, o.info.color, `${o.connectionId}${id}`)),
            )}
            {mySel.map((id) => outline(id, me.color, id, true))}
          </g>
        </svg>
        {resizeItem && resizeFrame && (
          <div
            className="board-layer-resize-frame"
            style={{
              left: (resizeItem.x + resizeItem.w / 2) * cam.s + cam.x - resizeFrame.width / 2,
              top: (resizeItem.y + resizeItem.h / 2) * cam.s + cam.y - resizeFrame.height / 2,
              ...resizeFrame,
            }}
          >
            <ResizeHandles color={me.color} />
          </div>
        )}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            transformOrigin: "0 0",
            transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.s})`,
            pointerEvents: "none",
          }}
        >
          {widgets.map((w) => {
            const def = WIDGETS[w.widgetType]
            if (!def) return null
            return (
              <WidgetShell
                key={w.id}
                w={w}
                def={def}
                scale={cam.s}
                color={me.color}
                stackOrder={widgetStack.get(w.id) ?? 0}
                focused={focusedWidget === w.id}
                onFocus={() => {
                  setFocusedWidget(w.id)
                  if (mySelRef.current.length) update({ selection: [] })
                }}
                gesture={gesture}
                patch={(p) => patchWidget(w.id, p)}
                updateData={(p) => updateWidgetData(w.id, p)}
                duplicate={() => duplicateWidget(w)}
                remove={() => {
                  removeWidget(w.id)
                  showRemoval([
                    {
                      ...w,
                      h: w.isCollapsed ? widgetHeaderHeight(w, def.defaultSize, cam.s) : w.h,
                    },
                  ])
                }}
              />
            )
          })}
        </div>
        {others.map(
          (o) =>
            o.presence.cursor && (
              <div
                key={o.connectionId}
                className="cursor-tag"
                style={{
                  position: "absolute",
                  left: o.presence.cursor.x * cam.s + cam.x,
                  top: o.presence.cursor.y * cam.s + cam.y,
                  right: "auto",
                  bottom: "auto",
                  transform: "none",
                  background: o.info.color,
                  pointerEvents: "none",
                }}
              >
                <Icon name="cursor" size={13} /> {o.info.name.split(" ")[0]}
              </div>
            ),
        )}
        {editing &&
          (() => {
            const l = items.find((i) => i.id === editing)
            if (!l) return null
            const k = cam.s
            const isText = l.kind === "text"
            const isNote = l.kind === "note"
            const isShape = isBoardShape(l.kind)
            const textWidth = Math.max(textMinWidth, l.w)
            const fs = 18 * k
            const lh = fs * 1.3
            const n = lineCount(l.text)
            let left = l.x * k + cam.x,
              top = l.y * k + cam.y
            let width = l.w * k
            const height = lh * n + 2
            if (isShape) {
              left += l.w * k * 0.12
              width = l.w * k * 0.76
              top += (l.h * k - lh * n) / 2
            }
            return (
              <textarea
                autoFocus
                aria-label={
                  isText ? "Edit text box" : isNote ? "Edit sticky note" : "Edit canvas text"
                }
                className={
                  isText
                    ? "board-text-type board-text-editor"
                    : isNote
                      ? "board-sticky-text board-sticky-editor"
                      : undefined
                }
                placeholder={isText ? "Type your text…" : isNote ? "Write a note…" : undefined}
                value={l.text ?? ""}
                onFocus={() => history.pause()}
                onBlur={(event) => {
                  history.resume()
                  setEditing(null)
                  if (isText && !event.currentTarget.value.trim()) remove([l.id])
                }}
                onChange={(e) => {
                  const v = e.target.value
                  patch(
                    l.id,
                    isText
                      ? {
                          text: v,
                          w: textWidth,
                          h: Math.max(l.h, measureTextHeight(textWidth, v)),
                          textBox: true,
                        }
                      : { text: v },
                  )
                }}
                onKeyDown={(e) => {
                  e.stopPropagation()
                  if (e.key === "Escape") e.currentTarget.blur()
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onPointerMove={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                style={
                  isText
                    ? {
                        left,
                        top,
                        width: textWidth,
                        height: Math.max(textMinHeight, l.h),
                        transform: `scale(${k})`,
                      }
                    : isNote
                      ? {
                          left,
                          top,
                          width: l.w,
                          height: l.h,
                          transform: `scale(${k})`,
                        }
                      : {
                          position: "absolute",
                          left,
                          top,
                          width,
                          height,
                          fontSize: fs,
                          lineHeight: `${lh}px`,
                          fontFamily: "DM Sans, sans-serif",
                          fontWeight: 500,
                          color: INK,
                          background: "transparent",
                          border: 0,
                          outline: 0,
                          resize: "none",
                          overflow: "hidden",
                          padding: 0,
                          margin: 0,
                          textAlign: isShape ? "center" : "left",
                          zIndex: 5,
                        }
                }
              />
            )
          })()}
        {!!removalMarks.length && (
          <svg className="board-removal-overlay" aria-hidden="true">
            <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.s})`}>
              {removalMarks.map(({ id, x, y, w, h }) => (
                <rect
                  key={id}
                  className="board-removal-mark"
                  x={x}
                  y={y}
                  width={Math.max(4, w)}
                  height={Math.max(4, h)}
                  rx={5}
                  vectorEffect="non-scaling-stroke"
                  onAnimationEnd={() =>
                    setRemovalMarks((current) => current.filter((mark) => mark.id !== id))
                  }
                />
              ))}
            </g>
          </svg>
        )}
      </main>
      <div className="canvas-position" title="Canvas coordinates at the top-left of your view">
        <span>X {Math.round(-cam.x / cam.s)}</span>
        <span>Y {Math.round(-cam.y / cam.s)}</span>
      </div>
      <div className="zoom-controls">
        <button type="button" onClick={() => zoomBy(1 / 1.2)} aria-label="Zoom out">
          −
        </button>
        <span>{Math.round(cam.s * 100)}%</span>
        <button type="button" onClick={() => zoomBy(1.2)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={fit} aria-label="Fit all content" title="Fit all content">
          <Icon name="zoom" size={17} />
        </button>
        <button
          type="button"
          className="canvas-origin"
          onClick={() => setCam(canvasOrigin)}
          aria-label="Reset view to origin"
          title="Reset to origin (0, 0)"
        >
          <Focus size={16} aria-hidden="true" /> Origin
        </button>
      </div>
      <div className="canvas-actions">
        <button onClick={() => history.undo()} disabled={!canUndo}>
          <Icon name="undo" size={18} />
        </button>
        <button className="redo" onClick={() => history.redo()} disabled={!canRedo}>
          <Icon name="undo" size={18} />
        </button>
      </div>
      <div className="board-hint">
        {tool === "eraser" && eraserMode === "precision"
          ? "Drag to erase parts of drawings and shapes."
          : (HINTS[tool] ?? HINTS.cursor)}
      </div>
    </div>
  )
}
