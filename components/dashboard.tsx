"use client"
import { useState, useTransition, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Ellipsis,
  ImageOff,
  ImagePlus,
  Pencil,
  Sparkle,
  X,
  ArrowRight,
  Star,
  Trash2,
} from "lucide-react"
import { RecycleBin } from "./recycle-bin"
import { BoardRenameDialog } from "./board-rename-dialog"
import { BoardThumbnailDialog } from "./board-thumbnail-dialog"
import type { RecycleBinItem } from "@/lib/recycle-bin"
import { BoardPreviewCard } from "./dashboard/board-preview-card"
import { DashboardSidebar } from "./dashboard/dashboard-sidebar"
import type { SpaceSummary } from "./space-settings"
import { deleteBoard, toggleFavorite, updateBoardThumbnail } from "@/app/actions"
import { Icon, type Page } from "./ui-kit"

export type BoardCard = {
  id: string
  title: string
  meta: string
  kind: string
  people: string[]
  favorite: boolean
  owned: boolean
  manageable: boolean
  thumbnailUrl?: string
}
export type DashData = {
  user: { id: string; name: string; email: string; emailVerified: boolean }
  workspaces: SpaceSummary[]
  current: SpaceSummary
  boards: BoardCard[]
  view: string
  recycleBin: RecycleBinItem[]
}

function DashboardGreeting({ name }: { name: string }) {
  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    const update = () => setNow(new Date())
    update()
    const timer = window.setInterval(update, 60_000)
    window.addEventListener("focus", update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", update)
    }
  }, [])

  const hour = now?.getHours() ?? 0
  let greeting = "Hello"
  if (hour >= 17) greeting = "Good evening"
  else if (hour >= 12) greeting = "Good afternoon"
  else if (hour >= 5) greeting = "Good morning"

  const dateLabel = now
    ?.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
    .toUpperCase()

  return (
    <div>
      <span className="kicker">{dateLabel ?? "\u00a0"}</span>
      <h1>
        {greeting}, {name.trim().split(/\s+/)[0]}{" "}
        <span className="tiny-sun" aria-hidden="true">
          <Sparkle size="1em" aria-hidden="true" />
        </span>
      </h1>
      <p>Pick up where you left off or start a new board.</p>
    </div>
  )
}

export function Dashboard({ data }: { data: DashData }) {
  const router = useRouter()
  const [isPending, start] = useTransition()
  const navigate = (path: string) => start(() => router.push(path))
  const go = (p: Page) =>
    navigate(p === "create" ? "/create" : p === "landing" ? "/" : "/dashboard")

  const collectionTitle = {
    mine: "My boards",
    shared: "Shared with me",
    favorites: "Your favorites",
    trash: "Recycle Bin",
  }[data.view]
  const trashView = data.view === "trash"

  // Board opening loading state
  const [openingBoard, setOpeningBoard] = useState<string | null>(null)
  const open = (id: string) => {
    setOpeningBoard(id)
    navigate(`/board/${id}`)
  }

  const openTemplate = (template: string) =>
    navigate(`/create?template=${encodeURIComponent(template)}`)

  // Card context menu state
  const [cardMenuOpen, setCardMenuOpen] = useState<string | null>(null)
  const [boardToRename, setBoardToRename] = useState<BoardCard | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [thumbnailBoardId, setThumbnailBoardId] = useState<string | null>(null)

  // Error banner
  const [error, setError] = useState("")
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(""), 3000)
    return () => clearTimeout(t)
  }, [error])

  // Close menu on outside click
  const menuRef = useRef<HTMLDivElement>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!cardMenuOpen) return
    const handler = (e: MouseEvent) => {
      if (
        e.target instanceof Element &&
        !e.target.closest(".card-menu") &&
        !menuRef.current?.contains(e.target)
      ) {
        setCardMenuOpen(null)
        setDeleteId(null)
      }
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [cardMenuOpen])

  const handleFavorite = async (b: BoardCard) => {
    setActionBusy(true)
    try {
      await toggleFavorite(b.id)
      router.refresh()
    } catch {
      setError("Failed to update favorite")
    } finally {
      setActionBusy(false)
      setCardMenuOpen(null)
    }
  }

  const handleRemoveThumbnail = async (boardId: string) => {
    setActionBusy(true)
    try {
      await updateBoardThumbnail(boardId, null)
      router.refresh()
      setCardMenuOpen(null)
    } catch {
      setError("Could not remove the thumbnail.")
    } finally {
      setActionBusy(false)
    }
  }

  const handleDelete = async (boardId: string) => {
    setActionBusy(true)
    try {
      await deleteBoard(boardId)
      setCardMenuOpen(null)
      setDeleteId(null)
      router.refresh()
      toast.success("Board moved to the Recycle Bin.", {
        action: { label: "View bin", onClick: () => navigate("/dashboard?view=trash") },
      })
    } catch {
      setError("Couldn’t move this board to the Recycle Bin. Try again.")
    } finally {
      setActionBusy(false)
    }
  }

  const [boardQuery, setBoardQuery] = useState("")
  const [trashQuery, setTrashQuery] = useState("")
  const query = trashView ? trashQuery : boardQuery
  const [listView, setListView] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const sharedEmpty = data.view === "shared" && data.boards.length === 0
  const boards = data.boards.filter((b) => b.title.toLowerCase().includes(query.toLowerCase()))
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog:modal")) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <div className="app-shell">
      <DashboardSidebar
        go={go}
        navigate={navigate}
        active={data.view}
        data={data}
        onError={setError}
      />
      <main className="workspace">
        {isPending && (
          <div className="route-progress" role="status" aria-live="polite">
            <span className="route-spinner" aria-hidden="true" />
            Opening your workspace…
          </div>
        )}
        {error && (
          <div
            className="error-banner"
            role="alert"
            style={{
              position: "fixed",
              top: 16,
              left: "50%",
              transform: "translateX(-50%)",
              background: "var(--red, #e55)",
              color: "#fff",
              padding: "8px 20px",
              borderRadius: 8,
              zIndex: 9999,
              display: "flex",
              gap: 12,
              alignItems: "center",
            }}
          >
            {error}
            <button
              aria-label="Dismiss error"
              onClick={() => setError("")}
              style={{
                background: "none",
                border: "none",
                color: "#fff",
                cursor: "pointer",
                fontWeight: 700,
              }}
            >
              <X size="15" aria-hidden="true" />
            </button>
          </div>
        )}
        <header className="workspace-top">
          <div className="search">
            <Icon name="search" size={18} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => (trashView ? setTrashQuery : setBoardQuery)(e.target.value)}
              placeholder={trashView ? "Search deleted items…" : "Search your boards..."}
            />
            <kbd>⌘ K</kbd>
          </div>
        </header>
        {!collectionTitle && (
          <>
            <section className="welcome-row">
              <DashboardGreeting name={data.user.name} />
              <div className="daily-note">
                <b>tiny reminder</b>
                <p>You don't need to have it all figured out.</p>
                <span>— your board</span>
              </div>
            </section>
            <section className="quick-start">
              <div className="row-heading">
                <h2>Start something</h2>
                <button onClick={() => go("create")}>
                  Browse all templates <Icon name="arrow" size={15} />
                </button>
              </div>
              <div className="template-row">
                <button
                  className="template-card blank"
                  onClick={() => openTemplate("Blank canvas")}
                  disabled={isPending}
                >
                  <div>
                    <Icon name="plus" size={29} />
                  </div>
                  <b>Blank board</b>
                  <small>Start from scratch</small>
                </button>
                <button
                  className="template-card brain"
                  onClick={() => openTemplate("Brainstorm")}
                  disabled={isPending}
                >
                  <div>
                    <span>IDEA</span>
                    <i>WHY?</i>
                    <b>
                      <ArrowRight size="1em" aria-hidden="true" />
                    </b>
                  </div>
                  <b>Brainstorm</b>
                  <small>Let it all out</small>
                </button>
                <button
                  className="template-card notes"
                  onClick={() => openTemplate("Study session")}
                  disabled={isPending}
                >
                  <div>
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                  <b>Study notes</b>
                  <small>Learn it your way</small>
                </button>
                <button
                  className="template-card map"
                  onClick={() => openTemplate("Mind map")}
                  disabled={isPending}
                >
                  <div>
                    <span>goal</span>
                    <span>next</span>
                    <span>idea</span>
                  </div>
                  <b>Mind map</b>
                  <small>Connect the dots</small>
                </button>
              </div>
            </section>
          </>
        )}
        <section className="recent">
          <div className="row-heading">
            {collectionTitle ? <h1>{collectionTitle}</h1> : <h2>Recent boards</h2>}
            <div className={sharedEmpty || trashView ? "hidden" : "view-btns"}>
              <button
                type="button"
                className={!listView ? "active" : ""}
                aria-label="Grid view"
                aria-pressed={!listView}
                onClick={() => setListView(false)}
              >
                <Icon name="grid" size={18} />
              </button>
              <button
                type="button"
                className={listView ? "active" : ""}
                aria-label="List view"
                aria-pressed={listView}
                onClick={() => setListView(true)}
              >
                <Icon name="menu" size={18} />
              </button>
            </div>
          </div>
          {trashView && <RecycleBin items={data.recycleBin} query={query} />}
          {data.view === "mine" && boards.length === 0 && (
            <p>
              {data.boards.length
                ? "No boards match your search."
                : "You don’t own any boards in this workspace yet."}
            </p>
          )}
          {sharedEmpty && (
            <section className="shared-empty" aria-labelledby="shared-empty-title">
              <div className="shared-empty-art" aria-hidden="true">
                <div className="shared-empty-board">
                  <span className="shared-empty-note coral" />
                  <span className="shared-empty-note yellow" />
                  <span className="shared-empty-note mint" />
                </div>
                <span className="shared-empty-spark">
                  <Sparkle size="1em" aria-hidden="true" />
                </span>
                <span className="shared-empty-share">
                  <Icon name="share" size={18} />
                </span>
              </div>
              <h2 id="shared-empty-title">No boards to display</h2>
              <p>You can start with a new board.</p>
              <button className="ink-btn" type="button" onClick={() => go("create")}>
                Start creating <Icon name="arrow" size={16} />
              </button>
            </section>
          )}
          {data.view === "shared" && !sharedEmpty && boards.length === 0 && (
            <p>No boards match your search.</p>
          )}
          {data.view === "favorites" && boards.length === 0 && (
            <p>
              {data.boards.length
                ? "No favorites match your search."
                : "You haven’t added any favorites yet."}
            </p>
          )}
          <div className={`boards-grid${listView ? " list" : ""}`}>
            {boards.map((board) => (
              <div key={board.id} style={{ position: "relative" }}>
                <BoardPreviewCard
                  board={board}
                  opening={openingBoard === board.id}
                  onOpen={() => open(board.id)}
                />
                <button
                  type="button"
                  className="card-menu"
                  aria-label={`Actions for ${board.title}`}
                  aria-expanded={cardMenuOpen === board.id}
                  aria-controls={
                    cardMenuOpen === board.id ? `board-actions-${board.id}` : undefined
                  }
                  ref={cardMenuOpen === board.id ? menuTriggerRef : undefined}
                  onClick={() => {
                    setCardMenuOpen(cardMenuOpen === board.id ? null : board.id)
                    setDeleteId(null)
                  }}
                >
                  {board.favorite && (
                    <Star className="card-favorite-mark" size={12} aria-hidden="true" />
                  )}
                  <Ellipsis size={17} aria-hidden="true" />
                </button>

                {cardMenuOpen === board.id && (
                  <div
                    id={`board-actions-${board.id}`}
                    ref={menuRef}
                    className="card-dropdown"
                    role="group"
                    aria-label="Board actions"
                    onKeyDown={(event) => {
                      if (event.key !== "Escape" || actionBusy) return
                      event.stopPropagation()
                      setCardMenuOpen(null)
                      setDeleteId(null)
                      menuTriggerRef.current?.focus()
                    }}
                  >
                    {deleteId === board.id ? (
                      <div className="card-action-panel">
                        <strong>Move to Recycle Bin?</strong>
                        <p>You can restore this board within 30 days.</p>
                        <div className="card-action-footer">
                          <button
                            type="button"
                            autoFocus
                            onClick={() => setDeleteId(null)}
                            disabled={actionBusy}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="card-action-primary card-action-danger"
                            onClick={() => void handleDelete(board.id)}
                            disabled={actionBusy}
                          >
                            {actionBusy ? "Moving…" : "Move to bin"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="card-action"
                          disabled={actionBusy}
                          onClick={() => void handleFavorite(board)}
                        >
                          <Star size={16} aria-hidden="true" />
                          {board.favorite ? "Remove from favorites" : "Add to favorites"}
                        </button>

                        {board.owned && (
                          <>
                            <button
                              type="button"
                              className="card-action"
                              disabled={actionBusy}
                              aria-haspopup="dialog"
                              onClick={() => {
                                menuTriggerRef.current?.focus()
                                setCardMenuOpen(null)
                                setThumbnailBoardId(board.id)
                              }}
                            >
                              <ImagePlus size={16} aria-hidden="true" />
                              {board.thumbnailUrl ? "Change thumbnail" : "Set thumbnail"}
                            </button>
                            {board.thumbnailUrl && (
                              <button
                                type="button"
                                className="card-action"
                                disabled={actionBusy}
                                onClick={() => void handleRemoveThumbnail(board.id)}
                              >
                                <ImageOff size={16} aria-hidden="true" /> Remove thumbnail
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          className="card-action"
                          disabled={actionBusy}
                          aria-haspopup="dialog"
                          onClick={() => {
                            menuTriggerRef.current?.focus()
                            setCardMenuOpen(null)
                            setBoardToRename(board)
                          }}
                        >
                          <Pencil size={16} aria-hidden="true" /> Rename
                        </button>
                        {board.manageable && (
                          <div className="card-action-divider">
                            <button
                              type="button"
                              className="card-action card-action-destructive"
                              disabled={actionBusy}
                              onClick={() => setDeleteId(board.id)}
                            >
                              <Trash2 size={16} aria-hidden="true" /> Delete
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
      {boardToRename && (
        <BoardRenameDialog
          board={boardToRename}
          onClose={() => setBoardToRename(null)}
          onRenamed={() => {
            router.refresh()
            toast.success("Board renamed.")
          }}
        />
      )}
      {thumbnailBoardId && (
        <BoardThumbnailDialog
          boardId={thumbnailBoardId}
          onClose={() => setThumbnailBoardId(null)}
          onSaved={() => {
            router.refresh()
            toast.success("Thumbnail saved.")
          }}
        />
      )}
    </div>
  )
}
