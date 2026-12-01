"use client"
import { useLatest } from "@/lib/utils/use-latest"
import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ChevronDown, ChevronUp, Copy, GripVertical, Lock, LockOpen, Trash2 } from "lucide-react"
import {
  DEFAULT_WIDGET_HEADER_HEIGHT,
  resizeBounds,
  sameBounds,
  widgetHeaderHeight,
  type ResizeBounds,
  type ResizeHandle,
} from "@/lib/board-resize"
import { usePointerFrame } from "@/lib/utils/use-pointer-frame"
import { ResizeHandles } from "../whiteboard/resize-handles"
import type { WSnap, WidgetDef, WidgetData } from "./registry"

type WidgetGesture = {
  pointerId: number
  sx: number
  sy: number
  scale: number
  bounds: ResizeBounds
  lastBounds: ResizeBounds
  handle?: ResizeHandle
}

type Props = {
  w: WSnap
  def: WidgetDef
  scale: number
  focused: boolean
  color: string
  stackOrder: number
  onFocus: () => void
  gesture: (on: boolean) => void
  patch: (p: Partial<Omit<WSnap, "id" | "data">>) => void
  updateData: (p: WidgetData) => void
  duplicate: () => void
  remove: () => void
}

export function WidgetShell({
  w,
  def,
  scale,
  focused,
  color,
  stackOrder,
  onFocus,
  gesture,
  patch,
  updateData,
  duplicate,
  remove,
}: Props) {
  const [busy, setBusy] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const drag = useRef<WidgetGesture | null>(null)
  const gestureRef = useLatest(gesture)

  useEffect(
    () => () => {
      if (drag.current) gestureRef.current(false)
    },
    [gestureRef],
  )

  useEffect(() => {
    const el = body.current
    if (!el) return
    const stop = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) e.stopPropagation()
    }
    el.addEventListener("wheel", stop)
    return () => el.removeEventListener("wheel", stop)
  }, [w.isCollapsed])

  const start = (e: React.PointerEvent<HTMLElement>, handle?: ResizeHandle) => {
    e.stopPropagation()
    if (w.isLocked || drag.current || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture(true)
    setBusy(true)
    const bounds = { x: w.x, y: w.y, w: w.w, h: w.h }
    drag.current = {
      pointerId: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      scale,
      handle,
      bounds,
      lastBounds: bounds,
    }
  }
  const pointerFrame = usePointerFrame(
    ({ clientX, clientY }: { clientX: number; clientY: number }) => {
      const d = drag.current
      if (!d || w.isLocked) return
      const dx = (clientX - d.sx) / d.scale
      const dy = (clientY - d.sy) / d.scale
      if (!d.handle) patch({ x: d.bounds.x + dx, y: d.bounds.y + dy })
      else if (!w.isCollapsed) {
        const bounds = resizeBounds(d.bounds, d.handle, dx, dy, {
          minSize: {
            w: Math.min(def.minSize.w, d.bounds.w),
            h: Math.min(def.minSize.h, d.bounds.h),
          },
        })
        if (!sameBounds(bounds, d.lastBounds)) {
          d.lastBounds = bounds
          patch(bounds)
        }
      }
    },
  )
  useEffect(() => {
    const active = drag.current
    if (!active || (!w.isLocked && !(w.isCollapsed && active.handle))) return
    pointerFrame.cancel()
    drag.current = null
    setBusy(false)
    gestureRef.current(false)
  }, [gestureRef, pointerFrame, w.isCollapsed, w.isLocked])
  const move = (e: React.PointerEvent) => {
    if (drag.current?.pointerId !== e.pointerId) return
    e.stopPropagation()
    pointerFrame.push({ clientX: e.clientX, clientY: e.clientY })
  }
  const end = (e: React.PointerEvent) => {
    if (drag.current?.pointerId !== e.pointerId) return
    e.stopPropagation()
    if (e.type === "pointerup") pointerFrame.push({ clientX: e.clientX, clientY: e.clientY })
    pointerFrame.flush()
    drag.current = null
    setBusy(false)
    gesture(false)
  }

  const C = def.Component
  const WidgetIcon = def.icon
  const LockIcon = w.isLocked ? Lock : LockOpen
  const CollapseIcon = w.isCollapsed ? ChevronDown : ChevronUp
  const noDrag = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation() }
  const headerHeight = widgetHeaderHeight(w, def.defaultSize, scale)

  return (
    <div
      className="board-widget-frame"
      data-focused={focused}
      data-board-widget-id={w.id}
      onPointerDownCapture={(e) => {
        if (e.button === 0) onFocus()
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      style={
        {
          position: "absolute",
          left: w.x,
          top: w.y,
          width: w.w,
          height: w.isCollapsed ? headerHeight : w.h,
          zIndex: stackOrder,
          "--widget-chrome-pixel": `${headerHeight / DEFAULT_WIDGET_HEADER_HEIGHT}px`,
        } as CSSProperties
      }
    >
      <div
        className="board-widget"
        data-widget={w.widgetType}
        style={{ outline: focused ? `2px solid ${color}` : undefined }}
      >
        <div
          className="board-widget-header"
          data-dragging={busy}
          data-locked={w.isLocked}
          onPointerDown={(event) => start(event)}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={end}
          style={{ height: headerHeight }}
        >
          <GripVertical className="board-widget-grip" size={15} aria-hidden="true" />
          <span className="board-widget-type">
            <WidgetIcon size={14} aria-hidden="true" />
          </span>
          <span className="board-widget-title" title={w.title}>
            {w.title}
          </span>
          <div className="board-widget-actions">
            <button
              {...noDrag}
              type="button"
              title={w.isLocked ? "Unlock widget" : "Lock widget"}
              aria-label={w.isLocked ? "Unlock widget" : "Lock widget"}
              onClick={() => patch({ isLocked: !w.isLocked })}
            >
              <LockIcon size={14} aria-hidden="true" />
            </button>
            <button
              {...noDrag}
              type="button"
              title={w.isCollapsed ? "Expand widget" : "Collapse widget"}
              aria-label={w.isCollapsed ? "Expand widget" : "Collapse widget"}
              aria-expanded={!w.isCollapsed}
              onClick={() => patch({ isCollapsed: !w.isCollapsed })}
            >
              <CollapseIcon size={15} aria-hidden="true" />
            </button>
            <button
              {...noDrag}
              type="button"
              title="Duplicate widget"
              aria-label="Duplicate widget"
              onClick={duplicate}
            >
              <Copy size={14} aria-hidden="true" />
            </button>
            <button
              {...noDrag}
              type="button"
              className="board-widget-delete"
              title="Delete widget"
              aria-label="Delete widget"
              disabled={w.isLocked}
              onClick={remove}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
        {!w.isCollapsed && (
          <div ref={body} className="board-widget-body" data-canvas-ignore>
            <C
              data={w.data}
              updateData={updateData}
              widgetId={w.id}
              scale={scale}
              width={w.w}
              height={w.h - headerHeight}
              isLocked={w.isLocked}
            />
            {busy && <div className="board-widget-drag-shield" />}
          </div>
        )}
      </div>
      {!w.isCollapsed && !w.isLocked && (
        <ResizeHandles
          color={color}
          scale={scale}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
        />
      )}
    </div>
  )
}
