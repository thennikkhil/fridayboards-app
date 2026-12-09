import { routeHandler } from "@/lib/route-handler"
import { assertBoardMember, BoardAccessError } from "@/lib/db/access"
import { getUser } from "@/lib/session"

export const GET = routeHandler(
  "board/status",
  "Couldn't check board access.",
  async (_request: Request, { params }: { params: Promise<{ boardId: string }> }) => {
    const { boardId } = await params
    const user = await getUser()
    const headers = { "Cache-Control": "private, no-store" }
    if (!user || !/^[a-f0-9]{24}$/.test(boardId))
      return Response.json({ error: "Board not found." }, { status: 404, headers })

    try {
      await assertBoardMember(user.id, boardId)
    } catch (error: unknown) {
      if (error instanceof BoardAccessError)
        return Response.json({ error: "Board not found." }, { status: 404, headers })
      throw error
    }
    return Response.json({}, { headers })
  },
)
