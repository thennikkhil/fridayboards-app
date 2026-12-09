import "server-only"

import { LiveblocksError } from "@liveblocks/node"
import { connectDb } from "@/lib/db"
import { deleteBoardFiles } from "@/lib/files"
import { liveblocks } from "@/lib/liveblocks"
import { Board, Favorite, Membership, Workspace } from "@/lib/models"
import { recycleBinCutoff } from "@/lib/recycle-bin"

const BATCH_SIZE = 10

async function purgeBoard(id: string) {
  try {
    await liveblocks.deleteRoom(id)
  } catch (error: unknown) {
    if (!(error instanceof LiveblocksError && error.status === 404)) throw error
  }
  await deleteBoardFiles(id)
  await Favorite.deleteMany({ boardId: id })
  await Board.deleteOne({ _id: id })
}

async function purgeBoards(boards: { _id: unknown }[]) {
  for (const board of boards) {
    try {
      await purgeBoard(String(board._id))
    } catch (error: unknown) {
      // Keep the board so the next cleanup can retry.
      console.error(
        "[recycle-bin] Could not purge an expired board",
        error instanceof Error ? error.name : "Unknown error",
      )
    }
  }
}

export async function emptyExpiredTrash() {
  try {
    await connectDb()
    const expired = { deletedAt: { $lte: recycleBinCutoff() } }
    const [boards, spaces] = await Promise.all([
      Board.find(expired)
        .sort({ deletedAt: 1 })
        .select("_id")
        .limit(BATCH_SIZE)
        .lean<{ _id: unknown }[]>(),
      Workspace.find(expired)
        .sort({ deletedAt: 1 })
        .select("_id")
        .limit(1)
        .lean<{ _id: unknown }[]>(),
    ])
    await purgeBoards(boards)
    for (const space of spaces) {
      const workspaceId = String(space._id)
      const spaceBoards = await Board.find({ workspaceId })
        .select("_id")
        .limit(BATCH_SIZE)
        .lean<{ _id: unknown }[]>()
      await purgeBoards(spaceBoards)
      if (!(await Board.exists({ workspaceId }))) {
        await Membership.deleteMany({ workspaceId })
        await Workspace.deleteOne({ _id: space._id, ...expired })
      }
    }
  } catch (error: unknown) {
    console.error(
      "[recycle-bin] Could not run recycle bin cleanup",
      error instanceof Error ? error.name : "Unknown error",
    )
  }
}
