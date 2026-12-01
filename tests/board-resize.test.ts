import { describe, expect, it } from "vitest"
import { resizeBounds, type ResizeHandle } from "../lib/board-resize"

const start = { x: 100, y: 200, w: 160, h: 80 }
const limits = { minSize: { w: 30, h: 20 } }

describe("canvas resize handles", () => {
  it.each<[ResizeHandle, number, number, number, number]>([
    ["nw", 120, 210, 140, 70],
    ["n", 100, 210, 160, 70],
    ["ne", 100, 210, 180, 70],
    ["e", 100, 200, 180, 80],
    ["se", 100, 200, 180, 90],
    ["s", 100, 200, 160, 90],
    ["sw", 120, 200, 140, 90],
    ["w", 120, 200, 140, 80],
  ])("resizes from %s and keeps the opposite sides fixed", (handle, x, y, w, h) => {
    expect(resizeBounds(start, handle, 20, 10, limits)).toEqual({ x, y, w, h })
  })

  it("stops at the minimum size without crossing the opposite corner", () => {
    expect(resizeBounds(start, "nw", 200, 200, limits)).toEqual({ x: 230, y: 260, w: 30, h: 20 })
  })

  it("preserves proportions around the opposite corner or edge midpoint", () => {
    const options = { ...limits, aspectRatio: 2 }
    expect(resizeBounds(start, "nw", -40, -20, options)).toEqual({ x: 60, y: 180, w: 200, h: 100 })
    expect(resizeBounds(start, "w", -40, 15, options)).toEqual({ x: 60, y: 190, w: 200, h: 100 })
    expect(resizeBounds(start, "n", 30, -20, options)).toEqual({ x: 80, y: 180, w: 200, h: 100 })
    expect(resizeBounds(start, "s", 0, -100, options)).toEqual({ x: 160, y: 200, w: 40, h: 20 })
  })

  it("allows wrapped text to grow while keeping the bottom edge anchored during a top resize", () => {
    const options = { ...limits, minHeightForWidth: (width: number) => width < 140 ? 120 : 50 }
    expect(resizeBounds(start, "nw", 40, 10, options)).toEqual({ x: 140, y: 160, w: 120, h: 120 })
    expect(resizeBounds(start, "w", 40, 0, options)).toEqual({ x: 140, y: 200, w: 120, h: 120 })
  })
})
