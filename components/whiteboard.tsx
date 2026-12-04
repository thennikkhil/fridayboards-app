"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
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
  useErrorListener,
  useCanUndo,
  useCanRedo,
} from "@liveblocks/react/suspense"
import { toast } from "sonner"
import { nanoid } from "nanoid"
import { Plus, Minus, Focus } from "lucide-react"
import type { Layer, WidgetLayer } from "@/lib/liveblocks-types"
import { CanvasUploadDialog, type UploadKind } from "./widgets/canvas-upload-dialog"
import { useCanvasMedia } from "./widgets/use-canvas-media"
import { WIDGETS, type WSnap, type WidgetData } from "./widgets/registry"
import { WidgetShell } from "./widgets/widget-shell"
import { Icon } from "./ui-kit"
import { BoardToolbar } from "./whiteboard/board-toolbar"
import { LayerEditor } from "./whiteboard/layer-editor"
import { canErasePrecisely, type ErasureCut } from "@/lib/board-eraser"
import { widgetHeaderHeight } from "@/lib/board-resize"
import { useBoardPointer, type ErasureTarget } from "./whiteboard/use-board-pointer"
import { useBoardCamera, canvasOrigin } from "./whiteboard/use-board-camera"
import { BoardTopbar } from "./whiteboard/board-topbar"
import { ResizeHandles } from "./whiteboard/resize-handles"

type Props = {
  board: { id: string; title: string }
  user: { id: string; name: string }
  canShare: boolean
  canLeave: boolean
}
import { CanvasLayer, pathD, renderLayer, type Item } from "./whiteboard/render-layer"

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
    let notified = false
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
          return
        }
        if (!response.ok) throw new Error("Board access check failed")
        notified = false
      } catch {
        if (!controller.signal.aborted && !notified) {
          toast.error("Couldn’t check board access. We’ll try again shortly.")
          notified = true
        }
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

const legacyImageHeaderHeight = 36
type RemovalMark = Pick<Item, "id" | "x" | "y" | "w" | "h">

function Board({ board, user, canShare, canLeave }: Props) {
  const [removalMarks, setRemovalMarks] = useState<RemovalMark[]>([])
  const ref = useRef<HTMLElement>(null)
  const [uploadKind, setUploadKind] = useState<UploadKind | null>(null)

  useErrorListener(() => {
    toast.error("The board couldn’t sync. Check your connection.", { id: "board-sync" })
  })
  const history = useHistory()
  const canUndo = useCanUndo()
  const canRedo = useCanRedo()
  const update = useUpdateMyPresence()
  const me = useSelf((m) => m.info)
  const mySel = useSelf((m) => m.presence.selection)
  const others = useOthers()
  const people = [user.name, ...others.map((o) => o.info.name)]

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

  const insertWidget = useMutation(
    ({ storage }, id: string, w: Omit<WidgetLayer, "data" | "z">, data: LsonObject) => {
      let m = storage.get("widgets")
      if (!m) {
        m = new LiveMap<string, LiveObject<WidgetLayer>>()
        storage.set("widgets", m)
      }
      m.set(id, new LiveObject<WidgetLayer>({ ...w, z: Date.now(), data: new LiveObject(data) }))
    },
    [],
  )
  const patchWidget = useMutation(
    ({ storage }, id: string, p: Partial<Omit<WidgetLayer, "data" | "z">>) => {
      storage.get("widgets")?.get(id)?.update(p)
    },
    [],
  )
  const focusWidget = useMutation(({ storage, setMyPresence, self }, id: string) => {
    const widgets = storage.get("widgets")
    const widget = widgets?.get(id)
    if (!widgets || !widget) return
    setFocusedWidget(id)
    if (self.presence.selection.length) setMyPresence({ selection: [] })

    const currentZ = widget.get("z")
    let highestOtherZ = -Infinity
    for (const [otherId, other] of widgets) {
      if (otherId !== id) highestOtherZ = Math.max(highestOtherZ, other.get("z"))
    }
    if (highestOtherZ >= currentZ) widget.set("z", Math.max(Date.now(), highestOtherZ + 1))
  }, [])

  // Pointer events inside embedded players stay in their iframe. Detect focus entering it.
  useEffect(() => {
    let timer: number
    const onBlur = () => {
      timer = window.setTimeout(() => {
        const frame = document.activeElement
        if (!(frame instanceof HTMLIFrameElement) || !ref.current?.contains(frame)) return
        const id = frame.closest<HTMLElement>("[data-board-widget-id]")?.dataset.boardWidgetId
        if (id) focusWidget(id)
      }, 0)
    }
    window.addEventListener("blur", onBlur)
    return () => {
      window.removeEventListener("blur", onBlur)
      window.clearTimeout(timer)
    }
  }, [focusWidget])

  const updateWidgetData = useMutation(({ storage }, id: string, p: WidgetData) => {
    storage.get("widgets")?.get(id)?.get("data").update(p)
  }, [])
  const removeWidget = useMutation(({ storage }, id: string) => {
    storage.get("widgets")?.delete(id)
  }, [])
  const gesture = (on: boolean) => (on ? history.pause() : history.resume())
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
      const marks = items.filter(({ id }) => ids.includes(id))
      removeLayers(ids)
      showRemoval(marks)
    },
    [items, removeLayers, showRemoval],
  )

  const { cam, setCam, zoomBy, fit } = useBoardCamera(ref, items, widgets)
  const {
    toolbar,
    pointerHandlers,
    erasePreview,
    editing,
    setEditing,
    draft,
    pen,
    textMeasureRef,
    measureTextHeight,
    resizeItem,
    resizeFrame,
  } = useBoardPointer({
    ref,
    items,
    cam,
    setCam,
    setFocusedWidget,
    insert,
    patch,
    remove,
    commitErasure,
  })
  const { tool, drawing, eraserMode, onPick: setTool } = toolbar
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
      },
      { ...w.data },
    )
  }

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

  useEffect(() => {
    const { documentElement: h, body: b } = document
    const prev = [h.style.overflow, b.style.overflow]
    h.style.overflow = b.style.overflow = "hidden"
    return () => {
      h.style.overflow = prev[0]
      b.style.overflow = prev[1]
    }
  }, [])
  const editedItem = editing ? items.find((item) => item.id === editing) : undefined
  const outline = (id: string, color: string, key: string, mine = false) => {
    const l = items.find((i) => i.id === id)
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
      <BoardTopbar board={board} people={people} canShare={canShare} canLeave={canLeave} />
      <BoardToolbar
        {...toolbar}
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
          backgroundPosition: `${cam.x}px ${cam.y}px`,
          backgroundSize: `${22 * cam.s}px ${22 * cam.s}px`,
        }}
        {...pointerHandlers}
        onDragOver={media.onDragOver}
        onDragLeave={media.onDragLeave}
        onDrop={(event) => void media.onDrop(event)}
      >
        <div
          ref={textMeasureRef}
          className="board-text-type board-text-measure"
          aria-hidden="true"
        />
        {media.isOver && <div className="board-drop-hint">Drop an image or PDF to add it</div>}
        <svg className="board-layer-plane">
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
          className="board-widget-plane"
          style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.s})` }}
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
                onFocus={() => focusWidget(w.id)}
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
                className="cursor-tag board-live-cursor"
                style={{
                  left: o.presence.cursor.x * cam.s + cam.x,
                  top: o.presence.cursor.y * cam.s + cam.y,
                  background: o.info.color,
                }}
              >
                <Icon name="cursor" size={13} /> {o.info.name.split(" ")[0]}
              </div>
            ),
        )}
        {editedItem && (
          <LayerEditor
            item={editedItem}
            cam={cam}
            measureTextHeight={measureTextHeight}
            onClose={() => setEditing(null)}
            patch={patch}
            remove={remove}
          />
        )}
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
          <Minus size={16} aria-hidden="true" />
        </button>
        <span>{Math.round(cam.s * 100)}%</span>
        <button type="button" onClick={() => zoomBy(1.2)} aria-label="Zoom in">
          <Plus size={16} aria-hidden="true" />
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
        <button aria-label="Undo" onClick={() => history.undo()} disabled={!canUndo}>
          <Icon name="undo" size={18} />
        </button>
        <button
          aria-label="Redo"
          className="redo"
          onClick={() => history.redo()}
          disabled={!canRedo}
        >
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
