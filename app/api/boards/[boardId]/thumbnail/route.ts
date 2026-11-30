import { connectDb } from "@/lib/db"
import { Board } from "@/lib/models"
import { getUser, isMember } from "@/lib/session"

export async function GET(_request: Request, { params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params
  const user = await getUser()
  const headers = { "Cache-Control": "private, no-store" }
  if (!user || !/^[a-f0-9]{24}$/.test(boardId)) return new Response(null, { status: 404, headers })

  await connectDb()
  const board = await Board.findOne({ _id: boardId, deletedAt: null })
    .select("+thumbnailData")
    .lean<{ workspaceId: string; thumbnailData?: string }>()
  if (!board?.thumbnailData || !(await isMember(user.id, board.workspaceId))) {
    return new Response(null, { status: 404, headers })
  }

  return new Response(new Uint8Array(Buffer.from(board.thumbnailData, "base64")), {
    headers: { ...headers, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" },
  })
}
