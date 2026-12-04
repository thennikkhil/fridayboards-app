import { notFound, redirect } from "next/navigation"
import { connectDb } from "@/lib/db"
import { Board } from "@/lib/models"
import { getBoardWorkspace } from "@/lib/db/access"
import { getUser } from "@/lib/session"
import type { BoardDoc } from "@/lib/models/types"
import { Whiteboard } from "@/components/whiteboard"

export const metadata = { title: "Study board" }

export const dynamic = "force-dynamic"

export default async function BoardPage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params
  const user = await getUser()
  if (!user) redirect(`/auth?next=/board/${boardId}`)
  await connectDb()
  const board = await Board.findOne({ _id: boardId, deletedAt: null })
    .lean<BoardDoc>()
    .catch(() => null)
  if (!board) notFound()
  const ws = await getBoardWorkspace(user.id, board)
  if (!ws) redirect("/dashboard")
  const canShare = board.ownerId === user.id || ws.ownerId === user.id
  return (
    <Whiteboard
      board={{ id: boardId, title: board.title }}
      user={{ id: user.id, name: user.name }}
      canShare={canShare}
      canLeave={!canShare}
    />
  )
}
