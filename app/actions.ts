"use server"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { nanoid } from "nanoid"
import { z } from "zod"
import { connectDb } from "@/lib/db"
import { getBoardWorkspace } from "@/lib/db/access"
import { getInvitedBoard } from "@/lib/db/board-invite"
import { WORKSPACE_INVITE_CODE, newWorkspaceInviteCode } from "@/lib/invite-codes"
import { Board, Favorite, Membership, Workspace } from "@/lib/models"
import type { BoardDoc, MembershipDoc } from "@/lib/models/types"
import {
  createWorkspaceFor,
  getMemberWorkspace,
  getWorkspaces,
  isMember,
  requireUser,
} from "@/lib/session"
import { spaceIcons, type SpaceIcon } from "@/lib/space-icons"
import { recycleBinCutoff } from "@/lib/recycle-bin"

const title = z.string().trim().min(1).max(80)
const OBJECT_ID = /^[0-9a-f]{24}$/

async function boardAccess(boardId: string, deleted = false) {
  const user = await requireUser()
  if (typeof boardId !== "string" || !OBJECT_ID.test(boardId.toLowerCase())) {
    throw new Error("Invalid board ID")
  }
  await connectDb()
  const board = await Board.findOne({
    _id: boardId,
    deletedAt: deleted ? { $gt: recycleBinCutoff() } : null,
  }).lean<BoardDoc>()
  const workspace = board && (await getBoardWorkspace(user.id, board))
  if (!board || !workspace) throw new Error("Not allowed")
  return { user, board, workspace }
}

async function ownedWorkspace(id: string) {
  const user = await requireUser()
  const workspace = OBJECT_ID.test(id) && (await getMemberWorkspace(user.id, id))
  if (!workspace || workspace.ownerId !== user.id)
    throw new Error("Only the space owner can change its settings")
  return { _id: id, ownerId: user.id, deletedAt: null }
}

export async function updateSpaceSettings(id: string, name: string, icon: SpaceIcon) {
  const filter = await ownedWorkspace(id)
  await Workspace.updateOne(filter, {
    $set: { name: title.parse(name), icon: z.enum(spaceIcons).parse(icon) },
  })
  revalidatePath("/dashboard")
}

export async function deleteSpace(id: string) {
  const filter = await ownedWorkspace(id)
  await Workspace.updateOne(filter, { $set: { deletedAt: new Date() } })
  const jar = await cookies()
  if (jar.get("ws")?.value === id) jar.delete("ws")
  revalidatePath("/dashboard")
}

export async function restoreSpace(id: string) {
  const user = await requireUser()
  await connectDb()
  const result = await Workspace.updateOne(
    { _id: id, ownerId: user.id, deletedAt: { $gt: recycleBinCutoff() } },
    { $unset: { deletedAt: 1 } },
  )
  if (!result.matchedCount) throw new Error("This space is no longer available to restore")
  revalidatePath("/dashboard")
}

export async function createWorkspace(name: string) {
  const user = await requireUser()
  const ws = await createWorkspaceFor(user.id, title.parse(name))
  ;(await cookies()).set("ws", String(ws._id), { path: "/" })
  revalidatePath("/dashboard")
  return String(ws._id)
}

export async function switchWorkspace(id: string) {
  const user = await requireUser()
  if (!(await isMember(user.id, id))) throw new Error("Not allowed")
  ;(await cookies()).set("ws", id, { path: "/" })
  revalidatePath("/dashboard")
}

export async function getSpaceInvite() {
  const user = await requireUser()
  const { current } = await getWorkspaces(user)
  let space = await getMemberWorkspace(user.id, current.id)
  if (!space) throw new Error("You no longer have access to this space")
  if (!WORKSPACE_INVITE_CODE.test(space.inviteCode)) {
    // Rotate legacy space codes because board links used to expose them.
    space =
      (await Workspace.findOneAndUpdate(
        { _id: current.id, inviteCode: space.inviteCode, deletedAt: null },
        { $set: { inviteCode: newWorkspaceInviteCode() } },
        { new: true },
      ).lean<typeof space>()) ?? (await getMemberWorkspace(user.id, current.id))
    if (!space || !WORKSPACE_INVITE_CODE.test(space.inviteCode)) {
      throw new Error("The workspace invite is no longer available")
    }
  }
  return { name: space.name, path: `/join/${encodeURIComponent(space.inviteCode)}` }
}

export async function createBoard(input: { title?: string; template?: string }) {
  const user = await requireUser()
  const { current } = await getWorkspaces(user)
  const b = await Board.create({
    workspaceId: current.id,
    ownerId: user.id,
    title: title.catch("Untitled board").parse(input.title ?? ""),
    template: input.template ?? "Blank canvas",
  })
  revalidatePath("/dashboard")
  return String(b._id)
}

export async function renameBoard(id: string, t: string) {
  const { board } = await boardAccess(id)
  const result = await Board.updateOne(
    { _id: board._id, workspaceId: board.workspaceId, deletedAt: null },
    { $set: { title: title.parse(t) } },
  )
  if (!result.matchedCount) throw new Error("This board is no longer available")
  revalidatePath("/dashboard")
}

export async function updateBoardThumbnail(id: string, formData: FormData | null) {
  const { user, board } = await boardAccess(id)
  if (board.ownerId !== user.id) throw new Error("Only the board owner can change its thumbnail")

  const filter = { _id: board._id, ownerId: user.id, deletedAt: null }
  if (formData === null) {
    await Board.updateOne(filter, { $unset: { thumbnailData: 1, thumbnailVersion: 1 } })
  } else {
    const file = formData.get("thumbnail")
    if (
      !(file instanceof File) ||
      file.type !== "image/webp" ||
      file.size < 20 ||
      file.size > 200 * 1024
    ) {
      throw new Error("Invalid thumbnail")
    }
    const bytes = Buffer.from(await file.arrayBuffer())
    if (
      bytes.toString("ascii", 0, 4) !== "RIFF" ||
      bytes.toString("ascii", 8, 12) !== "WEBP" ||
      bytes.readUInt32LE(4) !== bytes.length - 8
    ) {
      throw new Error("Invalid WebP image")
    }
    await Board.updateOne(filter, {
      $set: { thumbnailData: bytes.toString("base64"), thumbnailVersion: nanoid() },
    })
  }
  revalidatePath("/dashboard")
}

async function manageableBoard(id: string, deleted = false) {
  const { user, board, workspace } = await boardAccess(id, deleted)
  if (board.ownerId !== user.id && workspace.ownerId !== user.id) {
    throw new Error("Only the board or space owner can manage this board")
  }
  return board
}

export async function getBoardInvite(id: string) {
  const board = await manageableBoard(id)
  const activeBoard = { _id: board._id, deletedAt: null }
  const code = nanoid()
  const issued = await Board.updateOne(
    { ...activeBoard, inviteCode: null },
    { $set: { inviteCode: code } },
    { timestamps: false },
  )
  if (issued.matchedCount) return `/join/board/${code}`
  const invite = await Board.findOne(activeBoard)
    .select("inviteCode")
    .lean<{ inviteCode?: string }>()
  if (!invite?.inviteCode) throw new Error("The board invite is no longer available")
  return `/join/board/${invite.inviteCode}`
}

export async function acceptBoardInvite(code: string) {
  const user = await requireUser()
  const board = await getInvitedBoard(code)
  if (!board) redirect("/dashboard")
  const result = await Board.updateOne(
    { _id: board._id, workspaceId: board.workspaceId, inviteCode: code, deletedAt: null },
    { $addToSet: { collaboratorIds: user.id }, $pull: { leftByUserIds: user.id } },
    { timestamps: false },
  )
  if (!result.matchedCount) redirect("/dashboard")
  redirect(`/board/${board._id}`)
}

export async function leaveBoard(id: string) {
  const { user, board, workspace } = await boardAccess(id)
  if (board.ownerId === user.id || workspace.ownerId === user.id) {
    throw new Error("Board and space owners cannot leave this board")
  }
  await Board.updateOne(
    { _id: board._id, deletedAt: null },
    { $addToSet: { leftByUserIds: user.id }, $pull: { collaboratorIds: user.id } },
    { timestamps: false },
  )
  revalidatePath("/dashboard")
  revalidatePath(`/board/${board._id}`)
}

export async function deleteBoard(id: string) {
  const board = await manageableBoard(id)
  const now = new Date()
  // An old Mongoose schema can drop the deletion marker.
  const result = await Board.collection.updateOne(
    { _id: board._id, deletedAt: null },
    { $set: { deletedAt: now, updatedAt: now } },
  )
  if (!result.modifiedCount) throw new Error("This board could not be moved to the Recycle Bin")
  revalidatePath("/dashboard")
}

export async function restoreBoard(id: string) {
  const board = await manageableBoard(id, true)
  const result = await Board.collection.updateOne(
    { _id: board._id, deletedAt: { $gt: recycleBinCutoff() } },
    { $unset: { deletedAt: 1 }, $set: { updatedAt: new Date() } },
  )
  if (!result.matchedCount) throw new Error("This board is no longer available to restore")
  revalidatePath("/dashboard")
}

export async function toggleFavorite(id: string) {
  const { user } = await boardAccess(id)
  const r = await Favorite.deleteOne({ userId: user.id, boardId: id })
  if (!r.deletedCount) await Favorite.create({ userId: user.id, boardId: id })
  revalidatePath("/dashboard")
}

export async function joinWorkspace(code: string) {
  const user = await requireUser()
  if (typeof code !== "string" || !WORKSPACE_INVITE_CODE.test(code)) redirect("/dashboard")
  await connectDb()
  const ws = await Workspace.findOne({ inviteCode: code, deletedAt: null }).lean<{ _id: unknown }>()
  if (!ws) redirect("/dashboard")
  const workspaceId = String(ws._id)
  await Membership.updateOne(
    { workspaceId, userId: user.id },
    { $setOnInsert: { role: "member" } },
    { upsert: true },
  )
  ;(await cookies()).set("ws", workspaceId, { path: "/", httpOnly: true, sameSite: "lax" })
  redirect("/dashboard")
}

export async function rotateInviteCode(workspaceId: string) {
  const user = await requireUser()
  await connectDb()
  const m = await Membership.findOne({ workspaceId, userId: user.id }).lean<MembershipDoc>()
  if (m?.role !== "owner") throw new Error("Only the workspace owner can rotate the invite link")
  const inviteCode = newWorkspaceInviteCode()
  await Workspace.updateOne({ _id: workspaceId, deletedAt: null }, { inviteCode })
  revalidatePath("/dashboard")
  return inviteCode
}
