import { redirect } from "next/navigation"
import { connectDb } from "@/lib/db"
import { WORKSPACE_INVITE_CODE } from "@/lib/invite-codes"
import { Workspace } from "@/lib/models"
import { getUser } from "@/lib/session"
import { joinWorkspace } from "@/app/actions"
import { InactiveInvite, InviteConfirmation } from "../invite-confirmation"

export const metadata = { title: "Space invitation" }

// Prefetching an invite must never add a member.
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
