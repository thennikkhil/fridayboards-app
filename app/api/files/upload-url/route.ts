import { routeHandler } from "@/lib/route-handler"
import { randomUUID } from "node:crypto"
import { z } from "zod"

import { assertBoardMember, BoardAccessError } from "@/lib/db/access"
import { connectDb } from "@/lib/db"
import { FileModel } from "@/lib/models/file"
import { getUserId, jsonError } from "@/lib/files"
import { BOARD_FILE_EXTENSIONS, BOARD_FILE_TYPES, boardFileLimit } from "@/lib/board-file-types"
import { presignUpload } from "@/lib/r2"

const bodySchema = z.object({
  boardId: z.string().regex(/^[0-9a-f]{24}$/),
  fileName: z.string().min(1).max(200),
  sizeBytes: z.number().int().positive(),
  contentType: z.enum(BOARD_FILE_TYPES),
})

export const POST = routeHandler(
  "files/upload-url",
  "Couldn't start the upload. Try again in a moment.",
  async (request: Request) => {
    const userId = await getUserId(request)
    if (!userId) return jsonError(401, "Sign in to upload files.")

    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return jsonError(400, "Choose a PDF, JPG, PNG, WebP, or GIF file.")
    }

    const { boardId, fileName, sizeBytes, contentType } = parsed.data
    if (sizeBytes > boardFileLimit(contentType))
      return jsonError(400, "That file exceeds the upload size limit.")
    try {
      await assertBoardMember(userId, boardId)
    } catch (error: unknown) {
      if (!(error instanceof BoardAccessError)) throw error
      return jsonError(403, "You don't have access to this board.")
    }

    await connectDb()
    const key = `boards/${boardId}/${randomUUID()}.${BOARD_FILE_EXTENSIONS[contentType]}`
    const uploadUrl = await presignUpload(key, contentType)
    const file = await FileModel.create({
      boardId,
      uploaderId: userId,
      key,
      name: fileName,
      sizeBytes,
      contentType,
      status: "pending",
    })

    return Response.json(
      { fileId: String(file._id), uploadUrl },
      { headers: { "Cache-Control": "no-store" } },
    )
  },
)
