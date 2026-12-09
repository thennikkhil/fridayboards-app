import { expect, it } from "vitest"
import { getSlashMenuPosition } from "../components/widgets/notes/slash-command"

const viewport = { width: 280, top: 50, bottom: 240, menuWidth: 200, menuHeight: 100 }

it("keeps slash commands within a narrow widget", () => {
  expect(getSlashMenuPosition({ ...viewport, anchor: { x: 240, top: 66, bottom: 84 } })).toEqual({
    left: 74,
    top: 90,
    maxHeight: 100,
  })
})

it("flips above the caret and shrinks the menu if it cannot fit at its full height", () => {
  expect(
    getSlashMenuPosition({
      ...viewport,
      menuHeight: 300,
      anchor: { x: 20, top: 180, bottom: 198 },
    }),
  ).toEqual({
    left: 20,
    top: 56,
    maxHeight: 118,
  })
})

it("hides the menu when the note scrolls the caret out of view", () => {
  expect(getSlashMenuPosition({ ...viewport, anchor: { x: 20, top: 21, bottom: 38 } })).toBeNull()
})
