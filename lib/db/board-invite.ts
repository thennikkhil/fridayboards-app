import { connectDb } from "@/lib/db"
import { BOARD_INVITE_CODE } from "@/lib/invite-codes"
import { Board, Workspace } from "@/lib/models"
import type { BoardDoc } from "@/lib/models/types"

export async function getInvitedBoard(code: string) {
  if (typeof code !== "string" || !BOARD_INVITE_CODE.test(code)) return null
  await connectDb()
  const board = await Board.findOne({ inviteCode: code, deletedAt: null })
    .select("workspaceId title")
    .lean<Pick<BoardDoc, "_id" | "workspaceId" | "title">>()
  if (!board || !(await Workspace.exists({ _id: board.workspaceId, deletedAt: null }))) return null
  return board
}
