import { connectDb } from "@/lib/db";
import { Board } from "@/lib/models";
import { getMemberWorkspace } from "@/lib/session";

export class BoardAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BoardAccessError";
  }
}

/** Throws unless `userId` belongs to the workspace that owns `boardId`. */
export async function assertBoardMember(userId: string, boardId: string) {
  await connectDb();
  const board = await Board.findOne({ _id: boardId, deletedAt: null }).select("workspaceId").lean<{ workspaceId: string }>();
  if (!board) throw new BoardAccessError("Board not found");
  const workspace = await getMemberWorkspace(userId, board.workspaceId);
  if (!workspace) throw new BoardAccessError("Not a member of this workspace");
}
