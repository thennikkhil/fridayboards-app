import { beforeEach, describe, expect, it, vi } from "vitest"

const findBoard = vi.fn()
const getMemberWorkspace = vi.fn()

vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("@/lib/session", () => ({ getMemberWorkspace: (...a: unknown[]) => getMemberWorkspace(...a) }))
vi.mock("@/lib/models", () => ({
  Board: { findOne: (...a: unknown[]) => ({ select: () => ({ lean: () => findBoard(...a) }) }) },
}))

import { assertBoardMember, BoardAccessError } from "@/lib/db/access"

describe("assertBoardMember", () => {
  beforeEach(() => vi.clearAllMocks())

  it("rejects when the board does not exist", async () => {
    findBoard.mockResolvedValue(null)
    await expect(assertBoardMember("u1", "b1")).rejects.toThrow(BoardAccessError)
    expect(findBoard).toHaveBeenCalledWith({ _id: "b1", deletedAt: null })
  })

  it("rejects users who are not in the board's workspace", async () => {
    findBoard.mockResolvedValue({ workspaceId: "w1" })
    getMemberWorkspace.mockResolvedValue(null)
    await expect(assertBoardMember("u1", "b1")).rejects.toThrow("Not a member")
    expect(getMemberWorkspace).toHaveBeenCalledWith("u1", "w1")
  })

  it("allows workspace members", async () => {
    findBoard.mockResolvedValue({ workspaceId: "w1" })
    getMemberWorkspace.mockResolvedValue({ _id: "w1" })
    await expect(assertBoardMember("u1", "b1")).resolves.toBeUndefined()
  })
})
