'use client'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Copy, GripVertical, Lock, LockOpen, Trash2 } from 'lucide-react'
import { usePointerFrame } from '@/lib/utils/use-pointer-frame'
import type { WSnap, WidgetDef, WidgetData } from './registry'

const BAR = 36

type Props = {
  w: WSnap
  def: WidgetDef
  scale: number
  focused: boolean
  color: string
  stackOrder: number
  onFocus: () => void
  gesture: (on: boolean) => void
  patch: (p: Partial<Omit<WSnap, 'id' | 'data'>>) => void
  updateData: (p: WidgetData) => void
  duplicate: () => void
  remove: () => void
}

export function WidgetShell({ w, def, scale, focused, color, stackOrder, onFocus, gesture, patch, updateData, duplicate, remove }: Props) {
  const [busy, setBusy] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; kind: 'move' | 'resize'; sx: number; sy: number; ox: number; oy: number } | null>(null)
  const gestureRef = useRef(gesture)
  gestureRef.current = gesture

  useEffect(() => () => {
    if (drag.current) gestureRef.current(false)
  }, [])

  useEffect(() => {
    const el = body.current
    if (!el) return
    const stop = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) e.stopPropagation() }
    el.addEventListener('wheel', stop)
    return () => el.removeEventListener('wheel', stop)
  }, [w.isCollapsed])

  const start = (kind: 'move' | 'resize') => (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation()
    if (w.isLocked || drag.current || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture(true)
    setBusy(true)
    drag.current = {
      pointerId: e.pointerId, kind, sx: e.clientX, sy: e.clientY,
      ox: kind === 'move' ? w.x : w.w, oy: kind === 'move' ? w.y : w.h,
    }
    if (kind === 'move') patch({ z: Date.now() })
  }
  const pointerFrame = usePointerFrame(({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const d = drag.current
    if (!d) return
    const dx = (clientX - d.sx) / scale
    const dy = (clientY - d.sy) / scale
    if (d.kind === 'move') patch({ x: d.ox + dx, y: d.oy + dy })
    else patch({ w: Math.max(def.minSize.w, d.ox + dx), h: Math.max(def.minSize.h, d.oy + dy) })
  })
  const move = (e: React.PointerEvent) => {
    if (drag.current?.pointerId !== e.pointerId) return
    e.stopPropagation()
    pointerFrame.push({ clientX: e.clientX, clientY: e.clientY })
  }
  const end = (e: React.PointerEvent) => {
    if (drag.current?.pointerId !== e.pointerId) return
    e.stopPropagation()
    if (e.type === 'pointerup') pointerFrame.push({ clientX: e.clientX, clientY: e.clientY })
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

  return (
    <div
      className="board-widget"
      data-widget={w.widgetType}
      onPointerDown={(e) => { e.stopPropagation(); onFocus() }}
      onDoubleClick={(e) => e.stopPropagation()}
      style={{
        position: 'absolute', left: w.x, top: w.y, width: w.w, height: w.isCollapsed ? BAR : w.h,
        zIndex: stackOrder,
        outline: focused ? `2px solid ${color}` : undefined,
      }}
    >
      <div
        className="board-widget-header"
        data-dragging={busy}
        data-locked={w.isLocked}
        onPointerDown={start('move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        style={{ height: BAR }}
      >
        <GripVertical className="board-widget-grip" size={15} aria-hidden="true" />
        <span className="board-widget-type"><WidgetIcon size={14} aria-hidden="true" /></span>
        <span className="board-widget-title" title={w.title}>{w.title}</span>
        <div className="board-widget-actions">
          <button {...noDrag} type="button" title={w.isLocked ? 'Unlock widget' : 'Lock widget'}
            aria-label={w.isLocked ? 'Unlock widget' : 'Lock widget'} onClick={() => patch({ isLocked: !w.isLocked })}>
            <LockIcon size={14} aria-hidden="true" />
          </button>
          <button {...noDrag} type="button" title={w.isCollapsed ? 'Expand widget' : 'Collapse widget'}
            aria-label={w.isCollapsed ? 'Expand widget' : 'Collapse widget'} aria-expanded={!w.isCollapsed}
            onClick={() => patch({ isCollapsed: !w.isCollapsed })}>
            <CollapseIcon size={15} aria-hidden="true" />
          </button>
          <button {...noDrag} type="button" title="Duplicate widget" aria-label="Duplicate widget" onClick={duplicate}>
            <Copy size={14} aria-hidden="true" />
          </button>
          <button {...noDrag} type="button" className="board-widget-delete" title="Delete widget" aria-label="Delete widget"
            disabled={w.isLocked} onClick={remove}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      {!w.isCollapsed && (
        <div ref={body} className="board-widget-body" data-canvas-ignore>
          <C data={w.data} updateData={updateData} widgetId={w.id} scale={scale} isLocked={w.isLocked} />
          {busy && <div className="board-widget-drag-shield" />}
        </div>
      )}
      {!w.isCollapsed && !w.isLocked && (
        <div
          className="board-widget-resize"
          onPointerDown={start('resize')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        />
      )}
    </div>
  )
}
