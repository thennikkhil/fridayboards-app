import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  getMemberWorkspace,
  getWorkspaces,
  requireUser,
  updateWorkspace,
  replaceInvite,
  getCookie,
  deleteCookie,
} = vi.hoisted(() => ({
  getMemberWorkspace: vi.fn(),
  getWorkspaces: vi.fn(),
  requireUser: vi.fn(),
  updateWorkspace: vi.fn(),
  replaceInvite: vi.fn(),
  getCookie: vi.fn(),
  deleteCookie: vi.fn(),
}))

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("next/headers", () => ({ cookies: async () => ({ get: getCookie, delete: deleteCookie }) }))
vi.mock("@/lib/models", () => ({
  Workspace: {
    updateOne: updateWorkspace,
    findOneAndUpdate: (...args: unknown[]) => ({ lean: () => replaceInvite(...args) }),
  },
}))
vi.mock("@/lib/session", () => ({ getMemberWorkspace, getWorkspaces, requireUser }))

import { deleteSpace, getSpaceInvite, updateSpaceSettings } from "@/app/actions"

const spaceId = "000000000000000000000001"
const filter = { _id: spaceId, ownerId: "owner", deletedAt: null }

describe("space settings", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireUser.mockResolvedValue({ id: "owner" })
    getMemberWorkspace.mockResolvedValue({ ownerId: "owner" })
    getCookie.mockReturnValue({ value: spaceId })
  })

  it("saves the trimmed name and selected icon", async () => {
    await updateSpaceSettings(spaceId, "  Design studio  ", "palette")
    expect(updateWorkspace).toHaveBeenCalledWith(filter, {
      $set: { name: "Design studio", icon: "palette" },
    })
  })

  it("marks a deleted space and clears the active workspace cookie", async () => {
    await deleteSpace(spaceId)
    expect(updateWorkspace).toHaveBeenCalledWith(filter, { $set: { deletedAt: expect.any(Date) } })
    expect(deleteCookie).toHaveBeenCalledWith("ws")
  })

  it("rejects changes from members who do not own the space", async () => {
    requireUser.mockResolvedValue({ id: "member" })
    await expect(updateSpaceSettings(spaceId, "Design", "dot")).rejects.toThrow(
      "Only the space owner",
    )
    await expect(deleteSpace(spaceId)).rejects.toThrow("Only the space owner")
    expect(updateWorkspace).not.toHaveBeenCalled()
  })
})

describe("space invites", () => {
  const code = "space_abcdefghijklmnopqrstu"

  it("returns the existing invite for the active space", async () => {
    requireUser.mockResolvedValue({ id: "member" })
    getWorkspaces.mockResolvedValue({ current: { id: spaceId } })
    getMemberWorkspace.mockResolvedValue({ name: "Design studio", inviteCode: code })

    await expect(getSpaceInvite()).resolves.toEqual({
      name: "Design studio",
      path: `/join/${code}`,
    })
    expect(getMemberWorkspace).toHaveBeenLastCalledWith("member", spaceId)
  })

  it("replaces a legacy workspace code that may have appeared in a board link", async () => {
    requireUser.mockResolvedValue({ id: "member" })
    getWorkspaces.mockResolvedValue({ current: { id: spaceId } })
    getMemberWorkspace.mockResolvedValue({ name: "Design studio", inviteCode: "legacy1234" })
    replaceInvite.mockImplementation(async (_filter, update) => ({
      name: "Design studio",
      inviteCode: update.$set.inviteCode,
    }))

    const invite = await getSpaceInvite()
    expect(invite.path).toMatch(/^\/join\/space_[A-Za-z0-9_-]{21}$/)
    expect(replaceInvite).toHaveBeenLastCalledWith(
      { _id: spaceId, inviteCode: "legacy1234", deletedAt: null },
      { $set: { inviteCode: invite.path.slice("/join/".length) } },
      { new: true },
    )
  })

  it("withholds the invite if access to the active space was revoked", async () => {
    requireUser.mockResolvedValue({ id: "former-member" })
    getWorkspaces.mockResolvedValue({ current: { id: spaceId } })
    getMemberWorkspace.mockResolvedValue(null)

    await expect(getSpaceInvite()).rejects.toThrow("You no longer have access")
  })
})
