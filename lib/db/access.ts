import { connectDb } from "@/lib/db"
import { Board, Workspace } from "@/lib/models"
import type { BoardDoc, WorkspaceDoc } from "@/lib/models/types"
import { getMemberWorkspace } from "@/lib/session"

export class BoardAccessError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "BoardAccessError"
  }
}

export type BoardScope = Pick<BoardDoc, "workspaceId" | "collaboratorIds" | "leftByUserIds">

export async function getBoardWorkspace(
  userId: string,
  board: BoardScope,
): Promise<Pick<WorkspaceDoc, "ownerId"> | null> {
  if (board.leftByUserIds?.includes(userId)) return null

  const workspace = await getMemberWorkspace(userId, board.workspaceId)
  if (workspace) return workspace
  if (!board.collaboratorIds?.includes(userId)) return null

  return Workspace.findOne({ _id: board.workspaceId, deletedAt: null })
    .select("ownerId")
    .lean<Pick<WorkspaceDoc, "ownerId">>()
}

export async function assertBoardMember(userId: string, boardId: string) {
  await connectDb()
  const board = await Board.findOne({ _id: boardId, deletedAt: null })
    .select("workspaceId collaboratorIds leftByUserIds")
    .lean<BoardScope>()
  if (!board) throw new BoardAccessError("Board not found")
  if (!(await getBoardWorkspace(userId, board)))
    throw new BoardAccessError("Not a member of this board")
}
