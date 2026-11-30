import { connectDb } from "@/lib/db"
import { Board } from "@/lib/models"
import { getMemberWorkspace, getUser } from "@/lib/session"

export async function GET(_request: Request, { params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params
  const user = await getUser()
  const headers = { "Cache-Control": "private, no-store" }
  if (!user || !/^[a-f0-9]{24}$/.test(boardId)) return new Response(null, { status: 404, headers })

  await connectDb()
  const board = await Board.findOne({ _id: boardId, deletedAt: null }).select("workspaceId").lean<{ workspaceId: string }>()
  const workspace = board && await getMemberWorkspace(user.id, board.workspaceId)
  if (!workspace) return new Response(null, { status: 404, headers })
  return Response.json({}, { headers })
}
