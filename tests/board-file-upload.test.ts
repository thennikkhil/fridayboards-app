import { beforeEach, describe, expect, it, vi } from "vitest"
import { MAX_IMAGE_BYTES } from "@/lib/board-file-types"

const { checkAccess, createFile, findFile, deleteFile, deleteObject, readBytes, headObject, signUpload, signDownload } = vi.hoisted(() => ({
  checkAccess: vi.fn(), createFile: vi.fn(), findFile: vi.fn(), deleteFile: vi.fn(), deleteObject: vi.fn(),
  readBytes: vi.fn(), headObject: vi.fn(), signUpload: vi.fn(), signDownload: vi.fn(),
}))

vi.mock("@/lib/db/access", () => ({ assertBoardMember: checkAccess }))
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("@/lib/files", () => ({
  getUserId: async () => "member",
  jsonError: (status: number, error: string) => Response.json({ error }, { status }),
}))
vi.mock("@/lib/models/file", () => ({ FileModel: { create: createFile, findById: findFile, deleteOne: deleteFile } }))
vi.mock("@/lib/r2", () => ({
  deleteObject, headObject, readFirstBytes: readBytes, presignUpload: signUpload, presignDownload: signDownload,
}))

import { POST as startUpload } from "@/app/api/files/upload-url/route"
import { POST as confirmUpload } from "@/app/api/files/[fileId]/confirm/route"
import { GET as getUrl } from "@/app/api/files/[fileId]/url/route"

const boardId = "000000000000000000000001"
const fileId = "000000000000000000000002"
const params = { params: Promise.resolve({ fileId }) }
const request = new Request("http://localhost/api/files")
const saveFile = vi.fn()
const pngHeader = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)

function initImage(sizeBytes = 100) {
  return startUpload(new Request("http://localhost/api/files/upload-url", {
    method: "POST",
    body: JSON.stringify({ boardId, fileName: "picture.png", sizeBytes, contentType: "image/png" }),
  }))
}

describe("board image uploads", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    checkAccess.mockResolvedValue(undefined)
    createFile.mockResolvedValue({ _id: fileId })
    findFile.mockResolvedValue({
      _id: fileId, boardId, uploaderId: "member", status: "pending", contentType: "image/png",
      key: "boards/board/file.png", name: "picture.png", save: saveFile,
    })
    headObject.mockResolvedValue({ size: 100 })
    readBytes.mockResolvedValue(pngHeader)
    signUpload.mockResolvedValue("https://storage.example/upload")
    signDownload.mockResolvedValue("https://storage.example/download")
  })

  it("initializes a signed image upload for a board member", async () => {
    const response = await initImage()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ fileId, uploadUrl: "https://storage.example/upload" })
    expect(checkAccess).toHaveBeenCalledWith("member", boardId)
    expect(createFile).toHaveBeenCalledWith(expect.objectContaining({
      boardId, contentType: "image/png", key: expect.stringMatching(/\.png$/), status: "pending",
    }))
  })

  it("rejects oversized uploads and nonmembers", async () => {
    expect((await initImage(MAX_IMAGE_BYTES + 1)).status).toBe(400)
    checkAccess.mockRejectedValueOnce(new Error("Not a board member"))
    expect((await initImage()).status).toBe(403)
    expect(createFile).not.toHaveBeenCalled()
  })

  it("confirms an image and signs a download with its image MIME type", async () => {
    expect((await confirmUpload(request, params)).status).toBe(200)
    expect(saveFile).toHaveBeenCalledOnce()
    expect((await getUrl(request, params)).status).toBe(200)
    expect(signDownload).toHaveBeenCalledWith("boards/board/file.png", "picture.png", 600, "image/png")
  })

  it("rejects mismatched file content and still confirms legacy PDFs", async () => {
    const pdfHeader = new TextEncoder().encode("%PDF-1.7")
    readBytes.mockResolvedValue(pdfHeader)
    expect((await confirmUpload(request, params)).status).toBe(400)
    expect(deleteObject).toHaveBeenCalledWith("boards/board/file.png")

    findFile.mockResolvedValue({ _id: fileId, boardId, uploaderId: "member", key: "legacy.pdf", status: "pending", save: saveFile })
    expect((await confirmUpload(request, params)).status).toBe(200)
    expect(saveFile).toHaveBeenCalledOnce()
  })
})
