import { redirect } from "next/navigation"
import { connectDb } from "@/lib/db"
import { WORKSPACE_INVITE_CODE } from "@/lib/invite-codes"
import { Workspace } from "@/lib/models"
import { getUser } from "@/lib/session"
import { joinWorkspace } from "@/app/actions"
import { InactiveInvite, InviteConfirmation } from "../invite-confirmation"

/**
 * Invite links only show a confirmation screen. The membership is created by
 * a POST (server action), so merely opening or prefetching a link never joins
 * anyone to a workspace.
 */
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!WORKSPACE_INVITE_CODE.test(code)) return <InactiveInvite />

  const user = await getUser()
  if (!user) {
    const here = `/join/${encodeURIComponent(code)}`
    redirect(`/auth?next=${encodeURIComponent(here)}`)
  }

  await connectDb()
  const ws = await Workspace.findOne({ inviteCode: code, deletedAt: null })
    .select("name")
    .lean<{ name: string }>()
  if (!ws) return <InactiveInvite />

  async function accept() {
    "use server"
    await joinWorkspace(code)
  }

  return <InviteConfirmation name={ws.name} scope="workspace" accept={accept} />
}
