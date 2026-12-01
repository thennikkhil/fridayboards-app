import { beforeEach, describe, expect, it, vi } from "vitest"

const { findBoard, updateBoard, requireUser, getMemberWorkspace } = vi.hoisted(() => ({
  findBoard: vi.fn(),
  updateBoard: vi.fn(),
  requireUser: vi.fn(),
  getMemberWorkspace: vi.fn(),
}))

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("@/lib/session", () => ({ requireUser, getMemberWorkspace }))
vi.mock("@/lib/models", () => ({
  Board: {
    findOne: (...args: unknown[]) => ({ lean: () => findBoard(...args) }),
    updateOne: updateBoard,
  },
}))

import { renameBoard } from "@/app/actions"

const id = "000000000000000000000001"

describe("renameBoard", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    requireUser.mockResolvedValue({ id: "member" })
    findBoard.mockResolvedValue({ _id: id, workspaceId: "space" })
    getMemberWorkspace.mockResolvedValue({ _id: "space" })
    updateBoard.mockResolvedValue({ matchedCount: 1 })
  })

  it("trims the title and updates the active board for a member", async () => {
    await renameBoard(id, "  Planning board  ")
    expect(getMemberWorkspace).toHaveBeenCalledWith("member", "space")
    expect(updateBoard).toHaveBeenCalledWith(
      { _id: id, workspaceId: "space", deletedAt: null },
      { $set: { title: "Planning board" } },
    )
  })

  it("rejects nonmembers and malformed board IDs", async () => {
    getMemberWorkspace.mockResolvedValue(null)
    await expect(renameBoard(id, "New name")).rejects.toThrow("Not allowed")
    await expect(renameBoard({ $ne: null } as unknown as string, "New name")).rejects.toThrow(
      "Invalid board ID",
    )
    expect(findBoard).toHaveBeenCalledTimes(1)
    expect(updateBoard).not.toHaveBeenCalled()
  })

  it("rejects empty and oversized names", async () => {
    await expect(renameBoard(id, "   ")).rejects.toThrow()
    await expect(renameBoard(id, "a".repeat(81))).rejects.toThrow()
    expect(updateBoard).not.toHaveBeenCalled()
  })

  it("fails if the board is no longer active when the update runs", async () => {
    updateBoard.mockResolvedValue({ matchedCount: 0 })
    await expect(renameBoard(id, "New name")).rejects.toThrow("no longer available")
  })
})
