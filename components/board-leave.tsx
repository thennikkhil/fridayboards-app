"use client"

import { useId, useRef, useTransition } from "react"
import { LogOut } from "lucide-react"
import { toast } from "sonner"
import { leaveBoard } from "@/app/actions"

export function BoardLeave({ boardId }: { boardId: string }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, start] = useTransition()

  function leave() {
    start(async () => {
      try {
        await leaveBoard(boardId)
        window.location.replace("/dashboard?view=shared")
      } catch {
        toast.error("Couldn’t leave this board. Try again.")
      }
    })
  }

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <LogOut size={17} aria-hidden="true" /> Leave board
      </button>
      <dialog
        ref={dialog}
        className="profile-dialog board-share-dialog"
        aria-labelledby={id}
        onCancel={(event) => {
          if (pending) event.preventDefault()
        }}
      >
        <section>
          <h2 id={id}>Leave this board?</h2>
          <p>
            You’ll lose access to this board and keep any space memberships you have. You can rejoin
            with a valid board invite.
          </p>
          <footer>
            <button
              type="button"
              className="board-rename-cancel"
              disabled={pending}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button type="button" className="ink-btn small" disabled={pending} onClick={leave}>
              {pending ? "Leaving…" : "Leave board"}
            </button>
          </footer>
        </section>
      </dialog>
    </>
  )
}
