import { useHistory } from "@liveblocks/react/suspense"
import type { Layer } from "@/lib/liveblocks-types"
import { isBoardShape } from "@/lib/board-shapes"
import { lineCount, type Item } from "./render-layer"
import type { canvasOrigin } from "./use-board-camera"
import { textMinWidth, textMinHeight } from "./use-board-pointer"

type Props = {
  item: Item
  cam: typeof canvasOrigin
  measureTextHeight: (width: number, text: string) => number
  onClose: () => void
  patch: (id: string, changes: Partial<Layer>) => void
  remove: (ids: string[]) => void
}
export function LayerEditor({ item: l, cam, measureTextHeight, onClose, patch, remove }: Props) {
  const history = useHistory()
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
      aria-label={isText ? "Edit text box" : isNote ? "Edit sticky note" : "Edit canvas text"}
      className={
        isText
          ? "board-text-type board-text-editor"
          : isNote
            ? "board-sticky-text board-sticky-editor"
            : "board-layer-editor"
      }
      data-centered={isShape || undefined}
      placeholder={isText ? "Type your text…" : isNote ? "Write a note…" : undefined}
      value={l.text ?? ""}
      onFocus={() => history.pause()}
      onBlur={(event) => {
        history.resume()
        onClose()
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
                left,
                top,
                width,
                height,
                fontSize: fs,
                lineHeight: `${lh}px`,
              }
      }
    />
  )
}
