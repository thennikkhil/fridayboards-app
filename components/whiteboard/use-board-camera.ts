import { useCallback, useEffect, useState, type RefObject } from "react"
import type { Item } from "./render-layer"
import type { WSnap } from "../widgets/registry"

export const canvasOrigin = { x: 0, y: 0, s: 1 }
export function useBoardCamera(
  ref: RefObject<HTMLElement | null>,
  items: Item[],
  widgets: WSnap[],
) {
  const [cam, setCam] = useState(canvasOrigin)
  const zoomAt = useCallback(
    (px: number, py: number, f: number) =>
      setCam((c) => {
        const s = Math.min(4, Math.max(0.25, c.s * f))
        return { s, x: px - ((px - c.x) * s) / c.s, y: py - ((py - c.y) * s) / c.s }
      }),
    [],
  )
  const zoomBy = (f: number) => {
    const r = ref.current!.getBoundingClientRect()
    zoomAt(r.width / 2, r.height / 2, f)
  }
  const fit = () => {
    const ls = [...items, ...widgets.filter((widget) => widget.widgetType !== "image")]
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
  }, [ref, zoomAt])

  return { cam, setCam, zoomBy, fit }
}
