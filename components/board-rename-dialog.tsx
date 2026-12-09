"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import { useEffect, useId, useRef, useState, type FormEvent } from "react"
import { Pencil, X } from "lucide-react"
import { renameBoard } from "@/app/actions"

export function BoardRenameDialog({
  board,
  onClose,
  onRenamed,
}: {
  board: { id: string; title: string }
  onClose: () => void
  onRenamed: () => void
}) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(board.title)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  useErrorToast(error)
  const title = name.trim()
  const canSave = title.length > 0 && title !== board.title && !saving

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    setError("")
    try {
      await renameBoard(board.id, title)
      dialog.current?.close()
      onRenamed()
    } catch {
      setError("Couldn’t rename this board. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="profile-dialog board-rename-dialog"
      aria-labelledby={`${id}-heading`}
      onClose={onClose}
      onCancel={(event) => {
        if (saving) event.preventDefault()
      }}
      onClick={(event) => {
        if (!saving && event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <form onSubmit={save}>
        <header>
          <span className="board-rename-icon" aria-hidden="true">
            <Pencil size={17} />
          </span>
          <h2 id={`${id}-heading`}>Rename board</h2>
          <button
            type="button"
            className="board-rename-close"
            aria-label="Close rename dialog"
            disabled={saving}
            onClick={() => dialog.current?.close()}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <label htmlFor={`${id}-name`}>Board name</label>
        <input
          id={`${id}-name`}
          autoFocus
          required
          value={name}
          maxLength={80}
          readOnly={saving}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setName(event.target.value)
            setError("")
          }}
        />
        {error && <p role="alert">{error}</p>}
        <footer>
          <button
            type="button"
            className="board-rename-cancel"
            disabled={saving}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button type="submit" className="ink-btn small" disabled={!canSave}>
            {saving ? "Saving…" : "Save name"}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
