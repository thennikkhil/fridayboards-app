"use server"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { nanoid } from "nanoid"
import { z } from "zod"
import { connectDb } from "@/lib/db"
import { deleteBoardFiles } from "@/lib/files"
import { Board, Favorite, Membership, Workspace } from "@/lib/models"
import type { BoardDoc, MembershipDoc } from "@/lib/models/types"
import { createWorkspaceFor, getMemberWorkspace, getWorkspaces, isMember, requireUser } from "@/lib/session"
import { spaceIcons, type SpaceIcon } from "@/lib/space-icons"

const title = z.string().trim().min(1).max(80)
const OBJECT_ID = /^[0-9a-f]{24}$/

async function boardAccess(boardId: string) {
  const user = await requireUser()
  await connectDb()
  const board = await Board.findById(boardId).lean<BoardDoc>()
  const workspace = board && await getMemberWorkspace(user.id, board.workspaceId)
  if (!board || !workspace) throw new Error("Not allowed")
  return { user, board }
}

async function ownedWorkspace(id: string) {
  const user = await requireUser()
  const workspace = OBJECT_ID.test(id) && await getMemberWorkspace(user.id, id)
  if (!workspace || workspace.ownerId !== user.id) throw new Error("Only the space owner can change its settings")
  return { _id: id, ownerId: user.id, deletedAt: null }
}

export async function updateSpaceSettings(id: string, name: string, icon: SpaceIcon) {
  const filter = await ownedWorkspace(id)
  await Workspace.updateOne(filter, { $set: { name: title.parse(name), icon: z.enum(spaceIcons).parse(icon) } })
  revalidatePath("/dashboard")
}

export async function deleteSpace(id: string) {
  const filter = await ownedWorkspace(id)
  await Workspace.updateOne(filter, { $set: { deletedAt: new Date() } })
  const jar = await cookies()
  if (jar.get("ws")?.value === id) jar.delete("ws")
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

export async function createBoard(input: { title?: string; template?: string }) {
  const user = await requireUser()
  const { current } = await getWorkspaces(user) // workspace derived on the server
  const b = await Board.create({
    workspaceId: current.id,
    ownerId: user.id,
    title: title.catch("Untitled masterpiece").parse(input.title ?? ""),
    template: input.template ?? "Blank canvas",
  })
  revalidatePath("/dashboard")
  return String(b._id)
}

export async function renameBoard(id: string, t: string) {
  const { board } = await boardAccess(id)
  await Board.updateOne({ _id: board._id }, { title: title.parse(t) })
  revalidatePath("/dashboard")
}

export async function updateBoardThumbnail(id: string, formData: FormData | null) {
  const { user, board } = await boardAccess(id)
  if (board.ownerId !== user.id) throw new Error("Only the board owner can change its thumbnail")

  const filter = { _id: board._id, ownerId: user.id }
  if (formData === null) {
    await Board.updateOne(filter, { $unset: { thumbnailData: 1, thumbnailVersion: 1 } })
  } else {
    const file = formData.get("thumbnail")
    if (!(file instanceof File) || file.type !== "image/webp" || file.size < 20 || file.size > 200 * 1024) {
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

export async function deleteBoard(id: string) {
  const { user, board } = await boardAccess(id)
  const ws = await Membership.findOne({ workspaceId: board.workspaceId, userId: user.id }).lean<MembershipDoc>()
  if (board.ownerId !== user.id && ws?.role !== "owner") throw new Error("Only the board or workspace owner can delete")
  await deleteBoardFiles(id)
  await Promise.all([Board.deleteOne({ _id: board._id }), Favorite.deleteMany({ boardId: id })])
  revalidatePath("/dashboard")
}

export async function toggleFavorite(id: string) {
  const { user } = await boardAccess(id)
  const r = await Favorite.deleteOne({ userId: user.id, boardId: id })
  if (!r.deletedCount) await Favorite.create({ userId: user.id, boardId: id })
  revalidatePath("/dashboard")
}

/** Called from the join confirmation page (a POST), never from a plain GET. */
export async function joinWorkspace(code: string, boardId?: string) {
  const user = await requireUser()
  await connectDb()
  const ws = await Workspace.findOne({ inviteCode: code, deletedAt: null }).lean<{ _id: unknown }>()
  if (!ws) redirect("/dashboard")
  const workspaceId = String(ws._id)
  await Membership.updateOne({ workspaceId, userId: user.id }, { $setOnInsert: { role: "member" } }, { upsert: true })
  ;(await cookies()).set("ws", workspaceId, { path: "/", httpOnly: true, sameSite: "lax" })
  redirect(boardId && OBJECT_ID.test(boardId) ? `/board/${boardId}` : "/dashboard")
}

/** Owner-only: invalidates the old invite link by issuing a fresh code. */
export async function rotateInviteCode(workspaceId: string) {
  const user = await requireUser()
  await connectDb()
  const m = await Membership.findOne({ workspaceId, userId: user.id }).lean<MembershipDoc>()
  if (m?.role !== "owner") throw new Error("Only the workspace owner can rotate the invite link")
  const inviteCode = nanoid(10)
  await Workspace.updateOne({ _id: workspaceId, deletedAt: null }, { inviteCode })
  revalidatePath("/dashboard")
  return inviteCode
}
