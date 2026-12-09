import type { CSSProperties, PointerEvent } from "react"
import { RESIZE_HANDLES, type ResizeHandle } from "@/lib/board-resize"

export function ResizeHandles({
  color,
  scale = 1,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  color: string
  scale?: number
  onPointerDown?: (event: PointerEvent<HTMLDivElement>, handle: ResizeHandle) => void
  onPointerMove?: (event: PointerEvent) => void
  onPointerUp?: (event: PointerEvent) => void
}) {
  return (
    <div
      className="board-resize-handles"
      aria-hidden="true"
      style={{ "--resize-color": color, "--resize-pixel": `${1 / scale}px` } as CSSProperties}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {RESIZE_HANDLES.map((handle) => (
        <div
          key={handle}
          data-resize-handle={handle}
          onPointerDown={onPointerDown && ((event) => onPointerDown(event, handle))}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onLostPointerCapture={onPointerUp}
        />
      ))}
    </div>
  )
}
