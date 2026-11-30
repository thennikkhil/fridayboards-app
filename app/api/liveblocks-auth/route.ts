import { NextRequest } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { connectDb } from "@/lib/db"
import { Board } from "@/lib/models"
import { getMemberWorkspace } from "@/lib/session"
import { liveblocks } from "@/lib/liveblocks"
import { colorFor } from "@/lib/colors"
import type { BoardDoc } from "@/lib/models/types"

function isValidObjectId(id: string) {
  return /^[0-9a-f]{24}$/.test(id)
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return new Response("Unauthorized", { status: 401 })
  const { room } = await req.json()
  if (typeof room !== "string" || !isValidObjectId(room))
    return new Response("Bad Request", { status: 400 })
  await connectDb()
  const board = await Board.findOne({ _id: room, deletedAt: null }).lean<BoardDoc>().catch(() => null)
  const workspace = board && await getMemberWorkspace(session.user.id, board.workspaceId)
  if (!workspace)
    return new Response("Forbidden", { status: 403 })
  const s = liveblocks.prepareSession(session.user.id, {
    userInfo: { name: session.user.name, color: colorFor(session.user.id) },
  })
  s.allow(room, s.FULL_ACCESS)
  const { status, body } = await s.authorize()
  return new Response(body, { status })
}
