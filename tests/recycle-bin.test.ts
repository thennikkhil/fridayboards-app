import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { findBoard, updateBoard, updateSpace, getMemberWorkspace, requireUser } = vi.hoisted(() => ({
  findBoard: vi.fn(),
  updateBoard: vi.fn(),
  updateSpace: vi.fn(),
  getMemberWorkspace: vi.fn(),
  requireUser: vi.fn(),
}))

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("@/lib/session", () => ({ getMemberWorkspace, requireUser }))
vi.mock("@/lib/models", () => ({
  Board: {
    findOne: (...args: unknown[]) => ({ lean: () => findBoard(...args) }),
    collection: { updateOne: updateBoard },
  },
  Workspace: { updateOne: updateSpace },
}))

import { deleteBoard, restoreBoard, restoreSpace } from "@/app/actions"
import { daysUntilPurge, recycleBinCutoff } from "@/lib/recycle-bin"

const now = new Date("2026-12-01T00:00:00Z")
const cutoff = new Date("2026-11-01T00:00:00Z")
const boardId = "000000000000000000000001"
const spaceId = "000000000000000000000002"

describe("recycle bin", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(now)
    requireUser.mockResolvedValue({ id: "user" })
    findBoard.mockResolvedValue({ _id: boardId, ownerId: "user", workspaceId: spaceId })
    getMemberWorkspace.mockResolvedValue({ _id: spaceId, ownerId: "other-user" })
    updateBoard.mockResolvedValue({ matchedCount: 1, modifiedCount: 1 })
    updateSpace.mockResolvedValue({ matchedCount: 1 })
  })

  afterEach(() => vi.useRealTimers())

  it("keeps a deleted board record in the bin", async () => {
    await deleteBoard(boardId)
    expect(updateBoard).toHaveBeenCalledWith(
      { _id: boardId, deletedAt: null },
      { $set: { deletedAt: now, updatedAt: now } },
    )
  })

  it("reports an error when the deletion did not update the board", async () => {
    updateBoard.mockResolvedValue({ matchedCount: 0, modifiedCount: 0 })
    await expect(deleteBoard(boardId)).rejects.toThrow("could not be moved to the Recycle Bin")
  })

  it("restores boards only within the 30-day window and an active space", async () => {
    await restoreBoard(boardId)
    expect(getMemberWorkspace).toHaveBeenCalledWith("user", spaceId)
    expect(updateBoard).toHaveBeenCalledWith(
      { _id: boardId, deletedAt: { $gt: cutoff } },
      { $unset: { deletedAt: 1 }, $set: { updatedAt: now } },
    )
    getMemberWorkspace.mockResolvedValue(null)
    await expect(restoreBoard(boardId)).rejects.toThrow("Not allowed")
  })

  it("allows only the board or space owner to delete and restore", async () => {
    findBoard.mockResolvedValue({ _id: boardId, ownerId: "other-user", workspaceId: spaceId })
    await expect(deleteBoard(boardId)).rejects.toThrow("Only the board or space owner")
    await expect(restoreBoard(boardId)).rejects.toThrow("Only the board or space owner")
    expect(updateBoard).not.toHaveBeenCalled()
    getMemberWorkspace.mockResolvedValue({ _id: spaceId, ownerId: "user" })
    await expect(deleteBoard(boardId)).resolves.toBeUndefined()
    await expect(restoreBoard(boardId)).resolves.toBeUndefined()
  })

  it("restores only unexpired spaces owned by the current user", async () => {
    await restoreSpace(spaceId)
    expect(updateSpace).toHaveBeenCalledWith(
      { _id: spaceId, ownerId: "user", deletedAt: { $gt: cutoff } },
      { $unset: { deletedAt: 1 } },
    )
    updateSpace.mockResolvedValue({ matchedCount: 0 })
    await expect(restoreSpace(spaceId)).rejects.toThrow("no longer available")
  })

  it("expires an item at exactly 30 days", () => {
    expect(recycleBinCutoff()).toEqual(cutoff)
    expect(daysUntilPurge(cutoff, now.getTime())).toBe(0)
    expect(daysUntilPurge(new Date(cutoff.getTime() + 1), now.getTime())).toBe(1)
    expect(daysUntilPurge(now, now.getTime())).toBe(30)
  })
})
