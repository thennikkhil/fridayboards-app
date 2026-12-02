import { redirect } from "next/navigation"
import { acceptBoardInvite } from "@/app/actions"
import { getInvitedBoard } from "@/lib/db/board-invite"
import { BOARD_INVITE_CODE } from "@/lib/invite-codes"
import { getUser } from "@/lib/session"
import { InactiveInvite, InviteConfirmation } from "../../invite-confirmation"

export const metadata = { title: "Board invitation" }

export default async function JoinBoardPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!BOARD_INVITE_CODE.test(code)) return <InactiveInvite />
  if (!(await getUser())) {
    const here = `/join/board/${encodeURIComponent(code)}`
    redirect(`/auth?next=${encodeURIComponent(here)}`)
  }

  const board = await getInvitedBoard(code)
  if (!board) return <InactiveInvite />

  async function accept() {
    "use server"
    await acceptBoardInvite(code)
  }

  return <InviteConfirmation name={board.title} scope="board" accept={accept} />
}
