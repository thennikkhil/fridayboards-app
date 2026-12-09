import { after } from "next/server"
import { connectDb } from "@/lib/db"
import { emptyExpiredTrash } from "@/lib/empty-expired-trash"
import { listRecycleBin } from "@/lib/list-recycle-bin"
import { Board, Favorite, Workspace } from "@/lib/models"
import type { BoardDoc } from "@/lib/models/types"
import { getWorkspaces, requireUser } from "@/lib/session"
import { Dashboard } from "@/components/dashboard"

export const metadata = { title: "Your boards" }

export const dynamic = "force-dynamic"
const kinds = ["bio", "brand", "film", "thesis"]

function ago(d: Date) {
  const m = Math.round((Date.now() - +d) / 60000)
  if (m < 1) return "Edited just now"
  if (m < 60) return `Edited ${m} min ago`
  if (m < 1440) return `Edited ${Math.round(m / 60)} h ago`
  return `Edited ${Math.round(m / 1440)} d ago`
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>
}) {
  const { view = "home" } = await searchParams
  const user = await requireUser()
  const { list, current } = await getWorkspaces(user)
  await connectDb()
  after(emptyExpiredTrash)
  const trashView = view === "trash"
  const [spaceBoards, sharedBoards, favs, recycleBin] = await Promise.all([
    trashView
      ? []
      : Board.find({ workspaceId: current.id, deletedAt: null, leftByUserIds: { $ne: user.id } })
          .sort({ updatedAt: -1 })
          .lean<BoardDoc[]>(),
    view === "shared" || view === "favorites" ? listDirectShares(user.id, current.id) : [],
    trashView ? [] : Favorite.find({ userId: user.id }).lean(),
    trashView ? listRecycleBin(user.id, list) : [],
  ])
  const favSet = new Set(favs.map((f) => f.boardId))
  const ownedSpaceIds = new Set(list.filter((space) => space.owned).map((space) => space.id))
  const boards =
    sharedBoards.length > 0
      ? [...spaceBoards, ...sharedBoards].sort((a, b) => +b.updatedAt - +a.updatedAt)
      : spaceBoards
  const cards = boards
    .filter((b) =>
      view === "mine"
        ? b.ownerId === user.id
        : view === "shared"
          ? b.ownerId !== user.id
          : view === "favorites"
            ? favSet.has(String(b._id))
            : true,
    )
    .map((b) => {
      const id = String(b._id)
      return {
        id,
        title: b.title,
        meta: ago(b.updatedAt),
        favorite: favSet.has(id),
        owned: b.ownerId === user.id,
        manageable: b.ownerId === user.id || ownedSpaceIds.has(b.workspaceId),
        thumbnailUrl: b.thumbnailVersion
          ? `/api/boards/${id}/thumbnail?v=${b.thumbnailVersion}`
          : undefined,
        kind: kinds[parseInt(id.slice(-2), 16) % 4],
        people: b.ownerId === user.id ? [user.name[0].toUpperCase()] : [],
      }
    })
  return (
    <Dashboard
      data={{
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          emailVerified: user.emailVerified,
        },
        workspaces: list,
        current,
        boards: cards,
        view,
        recycleBin,
      }}
    />
  )
}

async function listDirectShares(userId: string, currentSpaceId: string) {
  const boards = await Board.find({
    collaboratorIds: userId,
    leftByUserIds: { $ne: userId },
    workspaceId: { $ne: currentSpaceId },
    deletedAt: null,
  }).lean<BoardDoc[]>()
  if (boards.length === 0) return boards
  const workspaceIds = [...new Set(boards.map((board) => board.workspaceId))]
  const active = await Workspace.find({ _id: { $in: workspaceIds }, deletedAt: null })
    .select("_id")
    .lean<{ _id: unknown }[]>()
  const activeIds = new Set(active.map(({ _id }) => String(_id)))
  return boards.filter(({ workspaceId }) => activeIds.has(workspaceId))
}
