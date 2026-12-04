import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"

const mocks = vi.hoisted(() => ({
  findBoard: vi.fn(),
  updateBoard: vi.fn(),
  requireUser: vi.fn(),
  getMemberWorkspace: vi.fn(),
  findWorkspace: vi.fn(),
  workspaceExists: vi.fn(),
  writeMembership: vi.fn(),
  setCookie: vi.fn(),
  getSession: vi.fn(),
  prepareSession: vi.fn(),
}))

vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("@/lib/session", () => ({
  requireUser: mocks.requireUser,
  getMemberWorkspace: mocks.getMemberWorkspace,
}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: mocks.setCookie }),
  headers: async () => new Headers(),
}))
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }))
vi.mock("@/lib/liveblocks", () => ({ liveblocks: { prepareSession: mocks.prepareSession } }))
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path)
  },
}))
vi.mock("@/lib/models", () => {
  const query = (find: typeof mocks.findBoard, filter: unknown) => {
    const lean = () => find(filter)
    return { lean, select: () => ({ lean }) }
  }
  return {
    Board: {
      findOne: (filter: unknown) => query(mocks.findBoard, filter),
      updateOne: mocks.updateBoard,
    },
    Workspace: {
      findOne: (filter: unknown) => query(mocks.findWorkspace, filter),
      exists: mocks.workspaceExists,
    },
    Membership: { updateOne: mocks.writeMembership },
  }
})

import { acceptBoardInvite, getBoardInvite, joinWorkspace, leaveBoard } from "@/app/actions"
import { POST as authorizeCanvas } from "@/app/api/liveblocks-auth/route"

const code = "abcdefghijklmnopqrstu"
const board = {
  _id: "000000000000000000000001",
  workspaceId: "000000000000000000000002",
  title: "Shared board",
  ownerId: "owner",
}

describe("board invitations", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "guest" })
    mocks.findBoard.mockResolvedValue(board)
    mocks.workspaceExists.mockResolvedValue({ _id: board.workspaceId })
    mocks.updateBoard.mockResolvedValue({ matchedCount: 1 })
  })

  it("adds the signed-in user only to the specific board resolved from the invite", async () => {
    await expect(acceptBoardInvite(code)).rejects.toThrow(`/board/${board._id}`)
    expect(mocks.findBoard).toHaveBeenCalledExactlyOnceWith({ inviteCode: code, deletedAt: null })
    expect(mocks.updateBoard).toHaveBeenCalledExactlyOnceWith(
      { _id: board._id, workspaceId: board.workspaceId, inviteCode: code, deletedAt: null },
      { $addToSet: { collaboratorIds: "guest" }, $pull: { leftByUserIds: "guest" } },
      { timestamps: false },
    )
    expect(mocks.writeMembership).not.toHaveBeenCalled()
    expect(mocks.setCookie).not.toHaveBeenCalled()
  })

  it("removes only the signed-in guest from the specific board they leave", async () => {
    mocks.findBoard.mockResolvedValue({ ...board, collaboratorIds: ["guest", "other-guest"] })
    mocks.findWorkspace.mockResolvedValue({ ownerId: "owner" })

    await leaveBoard(board._id)

    expect(mocks.updateBoard).toHaveBeenCalledExactlyOnceWith(
      { _id: board._id, deletedAt: null },
      { $addToSet: { leftByUserIds: "guest" }, $pull: { collaboratorIds: "guest" } },
      { timestamps: false },
    )
    expect(mocks.writeMembership).not.toHaveBeenCalled()
  })

  it("lets a space member leave and rejoin one board without changing their membership", async () => {
    mocks.getMemberWorkspace.mockResolvedValue({ ownerId: "owner" })
    mocks.getSession.mockResolvedValue({ user: { id: "guest" } })
    const sibling = "000000000000000000000003"
    let left = false
    mocks.findBoard.mockImplementation(async ({ _id }) =>
      _id === board._id && left ? { ...board, leftByUserIds: ["guest"] } : board,
    )
    mocks.updateBoard.mockImplementation(async (_filter, update) => {
      left = update.$addToSet.leftByUserIds === "guest"
      return { matchedCount: 1 }
    })
    mocks.prepareSession.mockReturnValue({
      allow: vi.fn(),
      FULL_ACCESS: ["room:write"],
      authorize: async () => ({ status: 200, body: "signed" }),
    })
    const request = (room: string) =>
      authorizeCanvas(
        new Request("http://localhost/api/liveblocks-auth", {
          method: "POST",
          body: JSON.stringify({ room }),
        }) as NextRequest,
      )

    await leaveBoard(board._id)
    expect((await request(board._id)).status).toBe(403)
    expect((await request(sibling)).status).toBe(200)

    await expect(acceptBoardInvite(code)).rejects.toThrow(`/board/${board._id}`)
    expect((await request(board._id)).status).toBe(200)
    expect(mocks.updateBoard).toHaveBeenLastCalledWith(
      { _id: board._id, workspaceId: board.workspaceId, inviteCode: code, deletedAt: null },
      { $addToSet: { collaboratorIds: "guest" }, $pull: { leftByUserIds: "guest" } },
      { timestamps: false },
    )
    expect(mocks.writeMembership).not.toHaveBeenCalled()
  })

  it("does not let an owner or an unrelated user leave the board", async () => {
    mocks.findBoard.mockResolvedValue({ ...board, collaboratorIds: ["owner"] })
    mocks.findWorkspace.mockResolvedValue({ ownerId: "owner" })
    await expect(leaveBoard(board._id)).rejects.toThrow("Not allowed")

    mocks.requireUser.mockResolvedValue({ id: "owner" })
    await expect(leaveBoard(board._id)).rejects.toThrow("Board and space owners cannot leave")
    expect(mocks.updateBoard).not.toHaveBeenCalled()
  })

  it("declines an inactive workspace or a board that changes before acceptance", async () => {
    mocks.workspaceExists.mockResolvedValueOnce(null)
    await expect(acceptBoardInvite(code)).rejects.toThrow("/dashboard")
    expect(mocks.updateBoard).not.toHaveBeenCalled()

    mocks.updateBoard.mockResolvedValueOnce({ matchedCount: 0 })
    await expect(acceptBoardInvite(code)).rejects.toThrow("/dashboard")
  })

  it("requires authentication before looking up or accepting any invitation", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("/auth"))
    await expect(acceptBoardInvite(code)).rejects.toThrow("/auth")
    expect(mocks.findBoard).not.toHaveBeenCalled()
    expect(mocks.updateBoard).not.toHaveBeenCalled()
  })

  it("keeps workspace and board codes separate and disables legacy workspace codes", async () => {
    await expect(acceptBoardInvite(`space_${code}`)).rejects.toThrow("/dashboard")
    await expect(joinWorkspace(code)).rejects.toThrow("/dashboard")
    await expect(joinWorkspace("legacy1234")).rejects.toThrow("/dashboard")
    expect(mocks.findBoard).not.toHaveBeenCalled()
    expect(mocks.findWorkspace).not.toHaveBeenCalled()
    expect(mocks.writeMembership).not.toHaveBeenCalled()
  })

  it("still accepts a freshly issued workspace invite through the workspace flow", async () => {
    mocks.findWorkspace.mockResolvedValue({ _id: board.workspaceId })
    await expect(joinWorkspace(`space_${code}`)).rejects.toThrow("/dashboard")
    expect(mocks.writeMembership).toHaveBeenCalledExactlyOnceWith(
      { workspaceId: board.workspaceId, userId: "guest" },
      { $setOnInsert: { role: "member" } },
      { upsert: true },
    )
    expect(mocks.updateBoard).not.toHaveBeenCalled()
  })

  it("lets a board owner issue a board-only link and preserves an existing code", async () => {
    mocks.requireUser.mockResolvedValue({ id: board.ownerId })
    mocks.getMemberWorkspace.mockResolvedValue({ ownerId: "space-owner" })

    const link = await getBoardInvite(board._id)
    expect(link).toMatch(/^\/join\/board\/[A-Za-z0-9_-]{21}$/)
    expect(mocks.updateBoard).toHaveBeenCalledExactlyOnceWith(
      { _id: board._id, deletedAt: null, inviteCode: null },
      { $set: { inviteCode: link.slice("/join/board/".length) } },
      { timestamps: false },
    )

    mocks.updateBoard.mockResolvedValue({ matchedCount: 0 })
    mocks.findBoard.mockResolvedValueOnce(board).mockResolvedValueOnce({ inviteCode: code })
    await expect(getBoardInvite(board._id)).resolves.toBe(`/join/board/${code}`)
  })

  it("withholds invite codes from direct collaborators", async () => {
    mocks.findBoard.mockResolvedValue({ ...board, collaboratorIds: ["guest"] })
    mocks.getMemberWorkspace.mockResolvedValue(null)
    mocks.findWorkspace.mockResolvedValue({ ownerId: "space-owner" })

    await expect(getBoardInvite(board._id)).rejects.toThrow("Only the board or space owner")
    expect(mocks.updateBoard).not.toHaveBeenCalled()
  })

  it("signs a canvas session only for the board that the guest accepted", async () => {
    const sibling = "000000000000000000000003"
    const allowed = new Set<string>()
    mocks.getSession.mockResolvedValue({ user: { id: "guest", name: "Guest" } })
    mocks.findBoard.mockImplementation(async (filter) => {
      if (filter.inviteCode === code) return board
      return {
        ...board,
        _id: filter._id,
        collaboratorIds: allowed.has(filter._id) ? ["guest"] : [],
      }
    })
    mocks.updateBoard.mockImplementation(async ({ _id }) => {
      allowed.add(_id)
      return { matchedCount: 1 }
    })
    mocks.getMemberWorkspace.mockResolvedValue(null)
    mocks.findWorkspace.mockResolvedValue({ ownerId: "owner" })
    const allow = vi.fn()
    const permissions = ["room:write"]
    mocks.prepareSession.mockReturnValue({
      allow,
      FULL_ACCESS: permissions,
      authorize: async () => ({ status: 200, body: "signed" }),
    })
    const requestRoom = (room: string) =>
      authorizeCanvas(
        new Request("http://localhost/api/liveblocks-auth", {
          method: "POST",
          body: JSON.stringify({ room }),
        }) as NextRequest,
      )

    expect((await requestRoom(board._id)).status).toBe(403)
    await expect(acceptBoardInvite(code)).rejects.toThrow(`/board/${board._id}`)
    expect((await requestRoom(board._id)).status).toBe(200)
    expect((await requestRoom(sibling)).status).toBe(403)
    expect(allow).toHaveBeenCalledExactlyOnceWith(board._id, permissions)
  })
})
