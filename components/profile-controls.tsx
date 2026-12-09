"use client"

import { brandName } from "@/lib/brand"
import { toast } from "sonner"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { LogOut, X } from "lucide-react"
import { authClient } from "@/lib/auth-client"

function ProfileControls({ name }: { name: string }) {
  const router = useRouter()
  const [draft, setDraft] = useState(name)
  const [busy, setBusy] = useState<"save" | "logout" | null>(null)
  const [message, setMessage] = useState("")

  async function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || busy) return
    setBusy("save")
    setMessage("")
    try {
      const { error } = await authClient.updateUser({ name: trimmed })
      if (error) throw error
      setDraft(trimmed)
      setMessage("Display name saved.")
      router.refresh()
    } catch {
      toast.error("Couldn’t save your name. Please try again.")
    } finally {
      setBusy(null)
    }
  }

  async function signOut() {
    setBusy("logout")
    setMessage("")
    try {
      const { error } = await authClient.signOut()
      if (error) throw error
      window.location.replace("/")
    } catch {
      toast.error("Couldn’t sign out. Please try again.")
      setBusy(null)
    }
  }

  return (
    <>
      <form onSubmit={saveName}>
        <label htmlFor="profile-name">Display name</label>
        <div className="profile-edit">
          <input
            id="profile-name"
            autoComplete="name"
            required
            maxLength={80}
            value={draft}
            disabled={!!busy}
            onChange={(event) => {
              setDraft(event.target.value)
              setMessage("")
            }}
          />
          <button
            className="ink-btn small"
            disabled={!!busy || !draft.trim() || draft.trim() === name}
          >
            {busy === "save" ? "Saving…" : "Save name"}
          </button>
        </div>
      </form>
      <footer>
        <div>
          <h3>Current session</h3>
          <p>Sign out of {brandName} on this device.</p>
        </div>
        <button className="profile-signout" disabled={!!busy} onClick={signOut}>
          <LogOut size={16} aria-hidden="true" /> {busy === "logout" ? "Signing out…" : "Sign out"}
        </button>
      </footer>
      <p className="profile-status" role="status">
        {message}
      </p>
    </>
  )
}

export function ProfileDialog({
  user,
  workspace,
  onClose,
}: {
  user: { name: string; email: string; emailVerified: boolean }
  workspace: string
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className="profile-dialog"
      aria-labelledby="profile-heading"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="profile-card">
        <div className="profile-title">
          <h2 id="profile-heading">Your profile</h2>
          <button type="button" aria-label="Close profile" onClick={() => ref.current?.close()}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <header>
          <span className="profile-avatar" aria-hidden="true">
            {user.name[0]?.toUpperCase()}
          </span>
          <div>
            <strong>{user.name}</strong>
          </div>
        </header>
        <dl>
          <dt>Email</dt>
          <dd>
            {user.email} <small>{user.emailVerified ? "Verified" : "Unverified"}</small>
          </dd>
          <dt>Current space</dt>
          <dd>{workspace}</dd>
        </dl>
        <ProfileControls name={user.name} />
      </div>
    </dialog>
  )
}
