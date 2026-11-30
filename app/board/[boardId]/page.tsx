import { notFound, redirect } from "next/navigation"
import { connectDb } from "@/lib/db"
import { Board } from "@/lib/models"
import { getMemberWorkspace, getUser } from "@/lib/session"
import { Whiteboard } from "@/components/whiteboard"

export const dynamic = "force-dynamic"

export default async function BoardPage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params
  const user = await getUser()
  if (!user) redirect(`/auth?next=/board/${boardId}`)
  await connectDb()
  const board = await Board.findOne({ _id: boardId, deletedAt: null }).lean<any>().catch(() => null)
  if (!board) notFound()
  const ws = await getMemberWorkspace(user.id, board.workspaceId)
  if (!ws) redirect("/dashboard")
  return (
    <Whiteboard
      board={{ id: boardId, title: board.title }}
      user={{ id: user.id, name: user.name }}
      inviteCode={ws.inviteCode}
    />
  )
}
