import { routeHandler } from "@/lib/route-handler"
import { assertBoardMember, BoardAccessError } from "@/lib/db/access"
import { connectDb } from "@/lib/db"
import { FileModel } from "@/lib/models/file"
import { getUserId, jsonError } from "@/lib/files"
import { presignDownload } from "@/lib/r2"

const EXPIRES_IN = 600

export const GET = routeHandler(
  "files/url",
  "Couldn't load the file. Try again in a moment.",
  async (request: Request, { params }: { params: Promise<{ fileId: string }> }) => {
    const { fileId } = await params
    const userId = await getUserId(request)
    if (!userId) return jsonError(401, "Sign in to view this file.")

    await connectDb()
    if (!/^[a-f0-9]{24}$/i.test(fileId)) return jsonError(404, "File not found.")
    const file = await FileModel.findById(fileId)
    if (!file || file.status !== "ready") return jsonError(404, "File not found.")

    try {
      await assertBoardMember(userId, file.boardId)
    } catch (error: unknown) {
      if (!(error instanceof BoardAccessError)) throw error
      return jsonError(403, "You don't have access to this file.")
    }

    const url = await presignDownload(file.key, file.name, EXPIRES_IN, file.contentType)
    return Response.json(
      { url, expiresIn: EXPIRES_IN },
      { headers: { "Cache-Control": "no-store" } },
    )
  },
)
