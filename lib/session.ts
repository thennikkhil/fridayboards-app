import { headers, cookies } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "./auth"
import { connectDb } from "./db"
import { newWorkspaceInviteCode } from "./invite-codes"
import { Workspace, Membership } from "./models"
import type { MembershipDoc, WorkspaceDoc } from "./models/types"

export async function getUser() {
  const s = await auth.api.getSession({ headers: await headers() })
  return s?.user ?? null
}

export async function requireUser() {
  const u = await getUser()
  if (!u) redirect("/auth")
  return u
}

export async function createWorkspaceFor(userId: string, name: string) {
  await connectDb()
  const ws = await Workspace.create({ name, ownerId: userId, inviteCode: newWorkspaceInviteCode() })
  await Membership.create({ workspaceId: String(ws._id), userId, role: "owner" })
  return ws
}

/** Workspaces the user belongs to + the current one (cookie, else first). Creates a default one if none. */
export async function getWorkspaces(user: { id: string; name: string }) {
  await connectDb()
  const ms = await Membership.find({ userId: user.id }).lean<MembershipDoc[]>()
  const spaces = await Workspace.find({
    _id: { $in: ms.map((m) => m.workspaceId) },
    deletedAt: null,
  })
    .sort({ createdAt: 1 })
    .lean<WorkspaceDoc[]>()
  if (!spaces.length) {
    spaces.push(await createWorkspaceFor(user.id, `${user.name.split(" ")[0]}'s space`))
  }
  const list = spaces.map((w) => ({
    id: String(w._id),
    name: w.name,
    icon: w.icon ?? "dot",
    owned: w.ownerId === user.id,
  }))
  const wanted = (await cookies()).get("ws")?.value
  const current = list.find((w) => w.id === wanted) ?? list[0]
  return { list, current }
}

export async function isMember(userId: string, workspaceId: string) {
  return !!(await getMemberWorkspace(userId, workspaceId))
}

export async function getMemberWorkspace(userId: string, workspaceId: string) {
  await connectDb()
  if (!(await Membership.exists({ userId, workspaceId }))) return null
  return Workspace.findOne({ _id: workspaceId, deletedAt: null }).lean<WorkspaceDoc>()
}
