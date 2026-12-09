import { expect, it } from "vitest"
import { notesLayout } from "../components/widgets/notes/notes-layout"

it("enlarges text and controls when either dimension grows", () => {
  const normal = notesLayout(420, 480, 1)
  for (const enlarged of [notesLayout(630, 480, 1), notesLayout(420, 720, 1)]) {
    expect(enlarged.textSize).toBeGreaterThan(normal.textSize)
    expect(enlarged.toolbarSize).toBeGreaterThan(normal.toolbarSize)
  }
})

it("keeps a large note readable at half zoom", () => {
  const zoomedOut = notesLayout(1120, 720, 0.5)
  const sameScreenSize = notesLayout(560, 360, 1)
  expect(zoomedOut.textSize * 0.5).toBeCloseTo(sameScreenSize.textSize)
  expect(zoomedOut.toolbarSize * 0.5).toBeCloseTo(sameScreenSize.toolbarSize)
  expect(sameScreenSize.textSize).toBeGreaterThan(20)
  expect(sameScreenSize.toolbarSize).toBeGreaterThan(16)
})

it("reserves width for the full toolbar even on narrow or tall notes", () => {
  for (const [width, height, zoom] of [
    [280, 1200, 1],
    [960, 400, 0.5],
    [280, 240, 0.25],
  ]) {
    expect(notesLayout(width, height, zoom).toolbarSize * 22).toBeLessThanOrEqual(width)
  }
})
