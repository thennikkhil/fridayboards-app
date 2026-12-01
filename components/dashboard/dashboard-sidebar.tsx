import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Settings, Trash2, X } from "lucide-react"
import { createWorkspace, switchWorkspace } from "@/app/actions"
import { Icon, Logo, type Page } from "../ui-kit"
import { SpaceMark, SpaceSettings } from "../space-settings"
import { ProfileDialog } from "../profile-controls"
import type { DashData } from "../dashboard"

export function DashboardSidebar({
  go,
  navigate,
  active = "home",
  data,
  onError,
}: {
  go: (page: Page) => void
  navigate: (path: string) => void
  active?: string
  data: DashData
  onError: (msg: string) => void
}) {
  const router = useRouter()
  const [isPending, start] = useTransition()
  const view = (v: string) => navigate(v === "home" ? "/dashboard" : `/dashboard?view=${v}`)
  const dots = ["coral", "blue", "yellow"]

  const [profileOpen, setProfileOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  // New workspace inline form
  const [newSpaceOpen, setNewSpaceOpen] = useState(false)
  const [newSpaceName, setNewSpaceName] = useState("")
  const [spaceBusy, setSpaceBusy] = useState(false)
  const spaceInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (newSpaceOpen) spaceInputRef.current?.focus()
  }, [newSpaceOpen])

  const submitNewSpace = async () => {
    const name = newSpaceName.trim()
    if (!name) return
    setSpaceBusy(true)
    try {
      await createWorkspace(name)
      router.refresh()
      setNewSpaceOpen(false)
      setNewSpaceName("")
    } catch {
      onError("Failed to create workspace")
    } finally {
      setSpaceBusy(false)
    }
  }

  return (
    <aside className="sidebar">
      <Logo />
      {active !== "mine" && active !== "shared" && active !== "favorites" && active !== "trash" && (
        <button className="new-board" onClick={() => go("create")}>
          <Icon name="plus" size={18} /> New board
        </button>
      )}
      <nav aria-label="Board views">
        <button className={active === "home" ? "active" : ""} onClick={() => view("home")}>
          <Icon name="home" />
          Home
        </button>
        <button className={active === "mine" ? "active" : ""} onClick={() => view("mine")}>
          <Icon name="board" />
          My boards
        </button>
        <button className={active === "shared" ? "active" : ""} onClick={() => view("shared")}>
          <Icon name="share" />
          Shared with me
        </button>
        <button
          className={active === "favorites" ? "active" : ""}
          onClick={() => view("favorites")}
        >
          <Icon name="star" />
          Favorites
        </button>
        <button
          className={active === "trash" ? "active" : ""}
          aria-label="Recycle Bin"
          onClick={() => view("trash")}
        >
          <Trash2 size={17} aria-hidden="true" />
          Recycle Bin
        </button>
      </nav>
      <div className="sidebar-label">
        SPACES{" "}
        <button
          onClick={() => {
            setNewSpaceOpen((o) => !o)
            setNewSpaceName("")
          }}
          aria-label="New space"
        >
          <Icon name="plus" size={15} />
        </button>
      </div>
      {newSpaceOpen && (
        <div className="new-space-form">
          <input
            ref={spaceInputRef}
            value={newSpaceName}
            onChange={(e) => setNewSpaceName(e.target.value)}
            placeholder="Space name…"
            disabled={spaceBusy}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitNewSpace()
              if (e.key === "Escape") {
                setNewSpaceOpen(false)
                setNewSpaceName("")
              }
            }}
          />
          <button onClick={submitNewSpace} disabled={spaceBusy || !newSpaceName.trim()}>
            {spaceBusy ? "…" : "Add"}
          </button>
          <button
            aria-label="Cancel new space"
            onClick={() => {
              setNewSpaceOpen(false)
              setNewSpaceName("")
            }}
          >
            <X size="15" aria-hidden="true" />
          </button>
        </div>
      )}
      <nav>
        {data.workspaces.map((w, i) => (
          <button
            key={w.id}
            aria-label={w.name}
            title={w.name}
            className={w.id === data.current.id ? "active" : ""}
            onClick={() =>
              start(async () => {
                try {
                  await switchWorkspace(w.id)
                  navigate("/dashboard")
                } catch {
                  onError("Couldn't switch workspaces. Please try again.")
                }
              })
            }
            disabled={isPending}
          >
            <SpaceMark icon={w.icon} color={dots[i % 3]} /> {isPending ? "Switching…" : w.name}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button
          type="button"
          className="space-settings-trigger"
          aria-label="Space settings"
          aria-haspopup="dialog"
          title="Space settings"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings size={17} aria-hidden="true" />
          <span>Space settings</span>
        </button>
        <button
          type="button"
          className="user dashboard-profile"
          aria-label="View profile"
          aria-haspopup="dialog"
          onClick={() => setProfileOpen(true)}
        >
          <span className="av a1">{data.user.name[0]?.toUpperCase()}</span>
          <span className="profile-link-label">
            <b>{data.user.name}</b>
            <small>View profile</small>
          </span>
          <Icon name="arrow" size={16} />
        </button>
        {profileOpen && (
          <ProfileDialog
            user={data.user}
            workspace={data.current.name}
            onClose={() => setProfileOpen(false)}
          />
        )}
        {settingsOpen && (
          <SpaceSettings
            key={data.current.id}
            space={data.current}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </div>
    </aside>
  )
}
