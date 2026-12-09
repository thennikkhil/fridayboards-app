import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { LoaderCircle } from "lucide-react"
import { toast } from "sonner"
import { renameBoard } from "@/app/actions"
import { BrandMark } from "../ui-kit"
import { BoardLeave } from "../board-leave"
import { BoardShare } from "../board-share"

export function BoardTopbar({
  board,
  people,
  canShare,
  canLeave,
}: {
  board: { id: string; title: string }
  people: string[]
  canShare: boolean
  canLeave: boolean
}) {
  const router = useRouter()
  const [, startT] = useTransition()
  const [title, setTitle] = useState(board.title)
  const [goingHome, setGoingHome] = useState(false)
  const [titleSaved, setTitleSaved] = useState(true)
  const saveTitle = () => {
    const t = title.trim()
    if (!t) return setTitle(board.title)
    if (t !== board.title)
      startT(async () => {
        setTitleSaved(false)
        try {
          await renameBoard(board.id, t)
          setTitleSaved(true)
        } catch {
          setTitle(board.title)
          setTitleSaved(true)
          toast.error("Couldn't save the board title. Please try again.")
        }
      })
  }
  return (
    <header className="board-topbar">
      <button
        className="board-home"
        onClick={() => {
          setGoingHome(true)
          router.push("/dashboard")
        }}
        disabled={goingHome}
        title="Back to dashboard"
        aria-label="Back to dashboard"
      >
        {goingHome ? (
          <LoaderCircle className="board-home-spinner" size={14} aria-hidden="true" />
        ) : (
          <BrandMark size={22} />
        )}
        <span className="board-home-label">Dashboard</span>
      </button>
      <div className="board-title">
        <input
          aria-label="Board name"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            setTitleSaved(false)
          }}
          onBlur={saveTitle}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <span>{titleSaved ? "Saved just now" : "Saving…"}</span>
      </div>
      <div className="board-presence">
        <div className="mini-avatars">
          {people.map((p, i) => (
            <i className={`av a${(i % 4) + 1}`} key={i} title={p}>
              {p[0]?.toUpperCase()}
            </i>
          ))}
        </div>
        <span>{people.length} here</span>
        {canShare && <BoardShare key={board.id} boardId={board.id} />}
        {canLeave && <BoardLeave key={board.id} boardId={board.id} />}
      </div>
    </header>
  )
}
