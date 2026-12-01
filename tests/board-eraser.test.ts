import { describe, expect, it } from "vitest"
import { canErasePrecisely, extendErasure, isPointErased } from "../lib/board-eraser"

const bounds = { x: 100, y: 100, w: 80, h: 40 }
const radius = 9

describe("precision eraser", () => {
  it("targets drawings and shapes", () => {
    expect(canErasePrecisely("path")).toBe(true)
    expect(canErasePrecisely("rect")).toBe(true)
    expect(canErasePrecisely("image")).toBe(false)
    expect(canErasePrecisely("note")).toBe(false)
  })

  it("cuts a round spot for a tap and leaves the rest of the layer selectable", () => {
    const point = { x: 120, y: 120 }
    const cut = extendErasure(bounds, radius, point, point)!
    expect(cut.paths).toEqual([[20, 20, 20, 20]])
    expect(isPointErased({ x: 128, y: 120 }, bounds, [cut])).toBe(true)
    expect(isPointErased({ x: 130, y: 120 }, bounds, [cut])).toBe(false)
  })

  it("intersects a fast swipe even when both events are outside the layer", () => {
    const from = { x: 80, y: 120 }
    const to = { x: 200, y: 120 }
    const cut = extendErasure(bounds, radius, from, to)!
    expect(cut.paths).toEqual([[-11, 20, 91, 20]])
    expect(isPointErased({ x: 150, y: 120 }, bounds, [cut])).toBe(true)
    expect(isPointErased({ x: 150, y: 135 }, bounds, [cut])).toBe(false)
    expect(extendErasure(bounds, radius, { ...from, y: 153 }, { ...to, y: 153 })).toBeUndefined()
  })

  it("moves and scales the cut along with the layer", () => {
    const cut = extendErasure(bounds, radius, { x: 120, y: 120 }, { x: 140, y: 120 })!
    const moved = { x: 300, y: 400, w: 160, h: 80 }
    expect(isPointErased({ x: 360, y: 440 }, moved, [cut])).toBe(true)
    expect(isPointErased({ x: 360, y: 460 }, moved, [cut])).toBe(false)
    expect(isPointErased({ x: 120, y: 120 }, moved, [cut])).toBe(false)
  })
})
