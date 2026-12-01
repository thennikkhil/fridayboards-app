import { beforeEach, describe, expect, it, vi } from "vitest"

const findBoard = vi.fn()
const findWorkspace = vi.fn()
const getMemberWorkspace = vi.fn()

vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("@/lib/session", () => ({
  getMemberWorkspace: (...a: unknown[]) => getMemberWorkspace(...a),
}))
vi.mock("@/lib/models", () => ({
  Board: { findOne: (...a: unknown[]) => ({ select: () => ({ lean: () => findBoard(...a) }) }) },
  Workspace: {
    findOne: (...a: unknown[]) => ({ select: () => ({ lean: () => findWorkspace(...a) }) }),
  },
}))

import { assertBoardMember, BoardAccessError } from "@/lib/db/access"

describe("assertBoardMember", () => {
  beforeEach(() => vi.resetAllMocks())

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

  it("allows a direct collaborator on the shared board and rejects a sibling in the same space", async () => {
    findBoard.mockImplementation(async ({ _id }) => ({
      workspaceId: "w1",
      collaboratorIds: _id === "b1" ? ["u1"] : ["someone-else"],
    }))
    getMemberWorkspace.mockResolvedValue(null)
    findWorkspace.mockResolvedValue({ ownerId: "owner" })

    await expect(assertBoardMember("u1", "b1")).resolves.toBeUndefined()
    await expect(assertBoardMember("u1", "b2")).rejects.toThrow(BoardAccessError)
    expect(findWorkspace).toHaveBeenCalledExactlyOnceWith({ _id: "w1", deletedAt: null })
  })

  it("rejects a collaborator when the parent workspace is inactive", async () => {
    findBoard.mockResolvedValue({ workspaceId: "w1", collaboratorIds: ["u1"] })
    getMemberWorkspace.mockResolvedValue(null)
    findWorkspace.mockResolvedValue(null)

    await expect(assertBoardMember("u1", "b1")).rejects.toThrow(BoardAccessError)
  })
})
