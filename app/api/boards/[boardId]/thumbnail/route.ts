import { routeHandler } from "@/lib/route-handler"
import { connectDb } from "@/lib/db"
import { getBoardWorkspace } from "@/lib/db/access"
import { Board } from "@/lib/models"
import type { BoardDoc } from "@/lib/models/types"
import { getUser } from "@/lib/session"

export const GET = routeHandler(
  "board/thumbnail",
  "Couldn't load the thumbnail.",
  async (_request: Request, { params }: { params: Promise<{ boardId: string }> }) => {
    const { boardId } = await params
    const user = await getUser()
    const headers = { "Cache-Control": "private, no-store" }
    if (!user || !/^[a-f0-9]{24}$/.test(boardId))
      return Response.json({ error: "Board not found." }, { status: 404, headers })

    await connectDb()
    const board = await Board.findOne({ _id: boardId, deletedAt: null })
      .select("workspaceId collaboratorIds +thumbnailData")
      .lean<Pick<BoardDoc, "workspaceId" | "collaboratorIds"> & { thumbnailData?: string }>()
    if (!board?.thumbnailData || !(await getBoardWorkspace(user.id, board))) {
      return Response.json({ error: "Board not found." }, { status: 404, headers })
    }

    return new Response(new Uint8Array(Buffer.from(board.thumbnailData, "base64")), {
      headers: { ...headers, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" },
    })
  },
)
