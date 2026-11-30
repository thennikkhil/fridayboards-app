import { beforeEach, describe, expect, it, vi } from "vitest"

const { findBoard, updateBoard, isMember, requireUser } = vi.hoisted(() => ({
  findBoard: vi.fn(),
  updateBoard: vi.fn(),
  isMember: vi.fn(),
  requireUser: vi.fn(),
}))

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("@/lib/files", () => ({ deleteBoardFiles: vi.fn() }))
vi.mock("@/lib/session", () => ({
  getUser: requireUser,
  requireUser,
  isMember,
  getMemberWorkspace: async () => (await isMember()) ? {} : null,
}))
vi.mock("@/lib/models", () => ({
  Board: {
    findById: () => ({ lean: findBoard, select: () => ({ lean: findBoard }) }),
    updateOne: updateBoard,
  },
}))

import { updateBoardThumbnail } from "@/app/actions"
import { GET } from "@/app/api/boards/[boardId]/thumbnail/route"

const boardId = "000000000000000000000001"
const board = { _id: boardId, ownerId: "owner", workspaceId: "space" }
const webp = "UklGRjgAAABXRUJQVlA4ICwAAACQAQCdASoCAAIAAUAmJaACdLoAA5gA/vBTH+j64RZGX/7Gb/56P/z0f6hgAA=="

function upload(bytes: Uint8Array<ArrayBuffer>) {
  const form = new FormData()
  form.set("thumbnail", new Blob([bytes], { type: "image/webp" }), "thumbnail.webp")
  return form
}

function fetchThumbnail() {
  return GET(new Request(`http://localhost/api/boards/${boardId}/thumbnail`), {
    params: Promise.resolve({ boardId }),
  })
}

describe("board thumbnails", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireUser.mockResolvedValue({ id: "owner" })
    findBoard.mockResolvedValue(board)
    isMember.mockResolvedValue(true)
  })

  it("stores the new image and version together, then removes both", async () => {
    await updateBoardThumbnail(boardId, upload(Uint8Array.from(Buffer.from(webp, "base64"))))
    expect(updateBoard).toHaveBeenCalledWith(
      { _id: boardId, ownerId: "owner" },
      { $set: { thumbnailData: webp, thumbnailVersion: expect.any(String) } },
    )

    await updateBoardThumbnail(boardId, null)
    expect(updateBoard).toHaveBeenLastCalledWith(
      { _id: boardId, ownerId: "owner" },
      { $unset: { thumbnailData: 1, thumbnailVersion: 1 } },
    )
  })

  it("rejects edits from another workspace member", async () => {
    requireUser.mockResolvedValue({ id: "member" })
    await expect(updateBoardThumbnail(boardId, null)).rejects.toThrow("Only the board owner")
    expect(updateBoard).not.toHaveBeenCalled()
  })

  it("rejects data that is mislabeled as WebP", async () => {
    await expect(updateBoardThumbnail(boardId, upload(new Uint8Array(24)))).rejects.toThrow("Invalid WebP")
    expect(updateBoard).not.toHaveBeenCalled()
  })

  it("serves the image to workspace members and hides it from other users", async () => {
    requireUser.mockResolvedValue({ id: "member" })
    findBoard.mockResolvedValue({ ...board, thumbnailData: webp })
    const response = await fetchThumbnail()
    expect(response.headers.get("Content-Type")).toBe("image/webp")
    expect(Buffer.from(await response.arrayBuffer()).toString("base64")).toBe(webp)

    isMember.mockResolvedValue(false)
    expect((await fetchThumbnail()).status).toBe(404)
  })
})
