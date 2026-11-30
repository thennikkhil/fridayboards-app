import { beforeEach, describe, expect, it, vi } from "vitest"

const { getMemberWorkspace, requireUser, updateWorkspace, getCookie, deleteCookie } = vi.hoisted(() => ({
  getMemberWorkspace: vi.fn(),
  requireUser: vi.fn(),
  updateWorkspace: vi.fn(),
  getCookie: vi.fn(),
  deleteCookie: vi.fn(),
}))

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("next/headers", () => ({ cookies: async () => ({ get: getCookie, delete: deleteCookie }) }))
vi.mock("@/lib/files", () => ({ deleteBoardFiles: vi.fn() }))
vi.mock("@/lib/models", () => ({ Workspace: { updateOne: updateWorkspace } }))
vi.mock("@/lib/session", () => ({ getMemberWorkspace, requireUser }))

import { deleteSpace, updateSpaceSettings } from "@/app/actions"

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
    expect(updateWorkspace).toHaveBeenCalledWith(filter, { $set: { name: "Design studio", icon: "palette" } })
  })

  it("marks a deleted space and clears the active workspace cookie", async () => {
    await deleteSpace(spaceId)
    expect(updateWorkspace).toHaveBeenCalledWith(filter, { $set: { deletedAt: expect.any(Date) } })
    expect(deleteCookie).toHaveBeenCalledWith("ws")
  })

  it("rejects changes from members who do not own the space", async () => {
    requireUser.mockResolvedValue({ id: "member" })
    await expect(updateSpaceSettings(spaceId, "Design", "dot")).rejects.toThrow("Only the space owner")
    await expect(deleteSpace(spaceId)).rejects.toThrow("Only the space owner")
    expect(updateWorkspace).not.toHaveBeenCalled()
  })
})
