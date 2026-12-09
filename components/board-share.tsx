"use client"

import { toast } from "sonner"
import { useId, useRef, useState, useTransition } from "react"
import { getBoardInvite } from "@/app/actions"
import { Icon } from "./ui-kit"

export function BoardShare({ boardId }: { boardId: string }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState("")
  const [message, setMessage] = useState("")
  const [pending, start] = useTransition()

  function loadLink() {
    setMessage("")
    start(async () => {
      try {
        const path = await getBoardInvite(boardId)
        setUrl(new URL(path, window.location.origin).href)
      } catch {
        toast.error("Couldn’t load the invite link.")
      }
    })
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setMessage("Invite link copied.")
    } catch {
      input.current?.focus()
      input.current?.select()
      toast.error("Copy the selected link to share it.")
    }
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal()
          if (!url && !pending) loadLink()
        }}
      >
        <Icon name="share" size={17} /> Share
      </button>
      <dialog
        ref={dialog}
        className="profile-dialog board-share-dialog"
        aria-labelledby={id}
        onClose={() => setMessage("")}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close()
        }}
      >
        <section>
          <h2 id={id}>Share this board</h2>
          <p>Anyone who accepts this invite can view and edit this board only.</p>
          {url && (
            <input
              ref={input}
              type="url"
              aria-label="Board invite link"
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
            />
          )}
          {(pending || message) && <p role="status">{pending ? "Loading invite…" : message}</p>}
          <footer>
            <button
              type="button"
              className="board-rename-cancel"
              onClick={() => dialog.current?.close()}
            >
              Done
            </button>
            {url ? (
              <button type="button" className="ink-btn small" onClick={() => void copy()}>
                Copy invite link
              </button>
            ) : (
              !pending && (
                <button type="button" className="ink-btn small" onClick={loadLink}>
                  Try again
                </button>
              )
            )}
          </footer>
        </section>
      </dialog>
    </>
  )
}
