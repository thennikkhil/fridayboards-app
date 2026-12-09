import { routeHandler } from "@/lib/route-handler"
import { NextRequest } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { assertBoardMember, BoardAccessError } from "@/lib/db/access"
import { liveblocks } from "@/lib/liveblocks"
import { colorFor } from "@/lib/colors"

function isValidObjectId(id: string) {
  return /^[0-9a-f]{24}$/.test(id)
}

export const POST = routeHandler(
  "liveblocks-auth",
  "Couldn't connect to this board.",
  async (req: NextRequest) => {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 })
    const room = (await req.json().catch(() => null))?.room
    if (typeof room !== "string" || !isValidObjectId(room))
      return Response.json({ error: "Bad Request" }, { status: 400 })
    try {
      await assertBoardMember(session.user.id, room)
    } catch (error: unknown) {
      if (error instanceof BoardAccessError)
        return Response.json({ error: "Forbidden" }, { status: 403 })
      throw error
    }
    const s = liveblocks.prepareSession(session.user.id, {
      userInfo: { name: session.user.name, color: colorFor(session.user.id) },
    })
    s.allow(room, s.FULL_ACCESS)
    const { status, body } = await s.authorize()
    if (status >= 400) return Response.json({ error: "Board authorization failed." }, { status })
    return new Response(body, {
      status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    })
  },
)
