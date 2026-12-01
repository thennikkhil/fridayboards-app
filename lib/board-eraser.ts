import type { ResizeBounds } from "./board-resize"
import { isBoardShape } from "./board-shapes"

export type EraserMode = "object" | "precision"
export type EraserPoint = { x: number; y: number }
export type ErasureCut = {
  width: number
  height: number
  radius: number
  paths: number[][]
}

export const PRECISION_ERASER_RADIUS = 9

export function canErasePrecisely(kind: string) {
  return kind === "path" || isBoardShape(kind)
}

export function extendErasure(
  bounds: ResizeBounds,
  radius: number,
  from: EraserPoint,
  to: EraserPoint,
  cut?: ErasureCut,
): ErasureCut | undefined {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (cut && dx === 0 && dy === 0) return cut

  // Clip the sweep to the layer plus the brush's reach to keep stored paths short.
  const pad = radius + 2
  let enter = 0
  let exit = 1
  for (const [start, delta, min, max] of [
    [from.x, dx, bounds.x - pad, bounds.x + bounds.w + pad],
    [from.y, dy, bounds.y - pad, bounds.y + bounds.h + pad],
  ]) {
    if (delta === 0) {
      if (start < min || start > max) return cut
      continue
    }
    const near = (min - start) / delta
    const far = (max - start) / delta
    enter = Math.max(enter, Math.min(near, far))
    exit = Math.min(exit, Math.max(near, far))
    if (enter > exit) return cut
  }
  const x1 = from.x + dx * enter - bounds.x
  const y1 = from.y + dy * enter - bounds.y
  const x2 = (exit === 1 ? to.x : from.x + dx * exit) - bounds.x
  const y2 = (exit === 1 ? to.y : from.y + dy * exit) - bounds.y
  const paths = cut?.paths ?? []
  const last = paths.at(-1)
  const nextPaths =
    last?.at(-2) === x1 && last.at(-1) === y1
      ? [...paths.slice(0, -1), [...last, x2, y2]]
      : [...paths, [x1, y1, x2, y2]]
  return { width: bounds.w, height: bounds.h, radius, paths: nextPaths }
}

export function isPointErased(
  point: EraserPoint,
  bounds: ResizeBounds,
  cuts: readonly ErasureCut[],
) {
  if (bounds.w <= 0 || bounds.h <= 0) return false
  return cuts.some(({ width, height, radius, paths }) => {
    const x = ((point.x - bounds.x) * width) / bounds.w
    const y = ((point.y - bounds.y) * height) / bounds.h
    for (const path of paths) {
      for (let i = 2; i < path.length; i += 2) {
        const ax = path[i - 2],
          ay = path[i - 1]
        const dx = path[i] - ax,
          dy = path[i + 1] - ay
        const lengthSquared = dx * dx + dy * dy
        const fraction = lengthSquared
          ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared))
          : 0
        if (Math.hypot(x - ax - fraction * dx, y - ay - fraction * dy) <= radius) return true
      }
    }
    return false
  })
}
