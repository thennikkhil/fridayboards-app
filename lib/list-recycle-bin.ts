import "server-only"

import { Board, Workspace } from "@/lib/models"
import { daysUntilPurge, recycleBinCutoff, type RecycleBinItem } from "@/lib/recycle-bin"

export async function listRecycleBin(
  userId: string,
  spaces: { id: string; name: string; owned: boolean }[],
) {
  const now = Date.now()
  const deletedAt = { $gt: recycleBinCutoff(now) }
  const spaceNames = new Map(spaces.map(({ id, name }) => [id, name]))
  const [boards, deletedSpaces] = await Promise.all([
    Board.find({
      workspaceId: { $in: [...spaceNames.keys()] },
      deletedAt,
      $or: [
        { ownerId: userId },
        { workspaceId: { $in: spaces.filter((space) => space.owned).map((space) => space.id) } },
      ],
    })
      .select("title workspaceId deletedAt")
      .sort({ deletedAt: -1 })
      .lean<{ _id: unknown; title: string; workspaceId: string; deletedAt: Date }[]>(),
    Workspace.find({ ownerId: userId, deletedAt })
      .select("name deletedAt")
      .sort({ deletedAt: -1 })
      .lean<{ _id: unknown; name: string; deletedAt: Date }[]>(),
  ])
  const items: RecycleBinItem[] = [
    ...deletedSpaces.map((space): RecycleBinItem => ({
      id: String(space._id),
      kind: "space",
      title: space.name,
      daysLeft: daysUntilPurge(space.deletedAt, now),
    })),
    ...boards.map((board): RecycleBinItem => ({
      id: String(board._id),
      kind: "board",
      title: board.title,
      spaceName: spaceNames.get(board.workspaceId),
      daysLeft: daysUntilPurge(board.deletedAt, now),
    })),
  ]
  return items
}
