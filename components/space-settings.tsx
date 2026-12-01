"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  BookOpen,
  Coffee,
  LayoutDashboard,
  Music,
  Palette,
  Rocket,
  Star,
  Trash2,
  X,
} from "lucide-react"
import { deleteSpace, updateSpaceSettings } from "@/app/actions"
import { spaceIcons, type SpaceIcon } from "@/lib/space-icons"

export type SpaceSummary = { id: string; name: string; icon: SpaceIcon; owned: boolean }

const icons = {
  board: LayoutDashboard,
  star: Star,
  book: BookOpen,
  palette: Palette,
  rocket: Rocket,
  music: Music,
  coffee: Coffee,
}

export function SpaceMark({ icon, color = "coral" }: { icon: SpaceIcon; color?: string }) {
  if (icon === "dot") return <span className={`space-dot ${color}`} aria-hidden="true" />
  const Icon = icons[icon]
  return <Icon className="space-mark" size={15} aria-hidden="true" />
}

export function SpaceSettings({ space, onClose }: { space: SpaceSummary; onClose: () => void }) {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(space.name)
  const [icon, setIcon] = useState(space.icon)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  useErrorToast(error)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError("")
    try {
      await action()
      dialog.current?.close()
      router.refresh()
    } catch {
      setError("Couldn’t update this space. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="profile-dialog space-settings"
      aria-labelledby="space-settings-title"
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault()
      }}
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="profile-card">
        <div className="profile-title">
          <div>
            <h2 id="space-settings-title">Space settings</h2>
            <p>{space.name}</p>
          </div>
          <button
            type="button"
            aria-label="Close space settings"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {space.owned ? (
          <>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void run(() => updateSpaceSettings(space.id, name, icon))
              }}
            >
              <label htmlFor="space-settings-name">Space name</label>
              <input
                id="space-settings-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={80}
                disabled={busy || confirmDelete}
              />
              <fieldset disabled={busy || confirmDelete}>
                <legend>Space icon</legend>
                <div className="space-icon-options">
                  {spaceIcons.map((option) => (
                    <label key={option} title={option}>
                      <input
                        type="radio"
                        name="space-icon"
                        value={option}
                        checked={icon === option}
                        aria-label={option}
                        onChange={() => setIcon(option)}
                      />
                      <SpaceMark icon={option} />
                    </label>
                  ))}
                </div>
              </fieldset>
              <button
                type="submit"
                className="ink-btn small"
                disabled={
                  busy ||
                  confirmDelete ||
                  !name.trim() ||
                  (name.trim() === space.name && icon === space.icon)
                }
              >
                Save changes
              </button>
            </form>
            <div className="space-setting-row">
              {confirmDelete ? (
                <>
                  <div>
                    <h3>Delete this space?</h3>
                    <p>
                      Members will lose access. You can restore the space and its boards from the
                      Recycle Bin for 30 days.
                    </p>
                  </div>
                  <div className="space-confirm-actions">
                    <button
                      type="button"
                      className="space-setting-button"
                      autoFocus
                      disabled={busy}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="space-setting-button danger"
                      disabled={busy}
                      onClick={() => void run(() => deleteSpace(space.id))}
                    >
                      Confirm deletion
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <h3>Delete space</h3>
                    <p>Remove the space and its boards for all members.</p>
                  </div>
                  <button
                    type="button"
                    className="space-setting-button danger"
                    disabled={busy}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={16} aria-hidden="true" /> Delete
                  </button>
                </>
              )}
            </div>
            {busy && <p role="status">Updating space…</p>}
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <p>Only the space owner can change these settings.</p>
        )}
      </div>
    </dialog>
  )
}
