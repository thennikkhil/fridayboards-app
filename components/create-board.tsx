"use client"
import { toast } from "sonner"
import { X, ArrowRight, ChartNoAxesColumnIncreasing } from "lucide-react"
import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { createBoard, getSpaceInvite } from "@/app/actions"
import { Icon, Logo } from "./ui-kit"

const templates = [
  ["Blank canvas", "Start with an empty board", "blank"],
  ["Brainstorm", "List questions for your group", "brain"],
  ["Study session", "Review a topic together", "study"],
  ["Project planner", "Plan tasks for a group project", "project"],
  ["Moodboard", "Collect visual references", "mood"],
  ["Mind map", "Map how concepts connect", "mind"],
  ["Retro playlist", "Collect music for study breaks", "retro"],
]

function SpaceInvite() {
  const [invite, setInvite] = useState<{ name: string; url: string } | null>(null)
  const [pending, startInvite] = useTransition()
  const [message, setMessage] = useState("")
  const linkInput = useRef<HTMLInputElement>(null)

  function toggleInvite() {
    setMessage("")
    if (invite) {
      setInvite(null)
      return
    }
    startInvite(async () => {
      try {
        const { name, path } = await getSpaceInvite()
        setInvite({ name, url: new URL(path, window.location.origin).href })
      } catch {
        toast.error("Couldn’t load the invite link. Try again.")
      }
    })
  }

  async function copyInvite() {
    if (!invite) return
    try {
      await navigator.clipboard.writeText(invite.url)
      setMessage("Invite link copied.")
    } catch {
      linkInput.current?.focus()
      linkInput.current?.select()
      toast.error("Copy the selected link to share it.")
    }
  }

  return (
    <div className="create-invite">
      <h3>Space access</h3>
      <button
        type="button"
        className="select-like"
        aria-expanded={!!invite}
        aria-controls="create-invite-link"
        onClick={toggleInvite}
        disabled={pending}
      >
        <span>
          <Icon name="link" size={18} />{" "}
          {pending ? "Loading invite…" : "Invite people to this space"}
        </span>
      </button>
      <div id="create-invite-link" hidden={!invite}>
        {invite && (
          <>
            <p>
              Anyone who joins with this link can view and edit boards in{" "}
              <strong>{invite.name}</strong>.
            </p>
            <input
              ref={linkInput}
              aria-label="Space invite link"
              value={invite.url}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
            <button type="button" className="create-invite-copy" onClick={copyInvite}>
              Copy invite link
            </button>
          </>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  )
}

export function CreateBoard({ initialTemplate }: { initialTemplate?: string }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [selected, setSelected] = useState(
    () => templates.find(([title]) => title === initialTemplate)?.[0] ?? templates[0][0],
  )
  const [name, setName] = useState("")
  const [openingDashboard, setOpeningDashboard] = useState(false)

  const create = () => {
    start(async () => {
      try {
        const id = await createBoard({ title: name, template: selected })
        router.replace(`/board/${id}`)
      } catch {
        toast.error("Couldn't create the board. Please try again.")
      }
    })
  }

  return (
    <div className="create-page">
      <header>
        <Logo />
        <button
          onClick={() => {
            setOpeningDashboard(true)
            router.push("/dashboard")
          }}
          disabled={openingDashboard}
        >
          {openingDashboard ? (
            "Opening dashboard…"
          ) : (
            <>
              Close <X size="1em" aria-hidden="true" />
            </>
          )}
        </button>
      </header>
      <main>
        <div className="create-heading">
          <h1>
            Create a
            <br />
            <em>study board</em>
          </h1>
          <p>Choose a template and give your board a name your group will recognize.</p>
        </div>
        <div className="create-layout">
          <section className="template-picker">
            <h3>Choose a template</h3>
            <div className="creation-grid">
              {templates.map(([title, desc, kind]) => (
                <button
                  key={title}
                  className={`creation-card ${selected === title ? "selected" : ""}`}
                  aria-pressed={selected === title}
                  onClick={() => setSelected(title)}
                  disabled={busy}
                >
                  <div className={`creation-preview ${kind}`}>
                    {kind === "blank" && <span className="blank-face">·ᴗ·</span>}
                    {kind === "brain" && (
                      <>
                        <span>IDEA</span>
                        <i>WHY?</i>
                        <b>
                          <ArrowRight size="1em" aria-hidden="true" />
                        </b>
                      </>
                    )}
                    {kind === "study" && (
                      <>
                        <i />
                        <i />
                        <b>A+</b>
                      </>
                    )}
                    {kind === "project" && (
                      <>
                        <span />
                        <span />
                        <span />
                      </>
                    )}
                    {kind === "mood" && (
                      <>
                        <i />
                        <i />
                        <i />
                      </>
                    )}
                    {kind === "mind" && (
                      <>
                        <b />
                        <span />
                        <span />
                        <span />
                      </>
                    )}
                    {kind === "retro" && (
                      <>
                        <div className="cassette">
                          MIX
                          <br />
                          01
                        </div>
                        <div className="retro-lines">
                          <ChartNoAxesColumnIncreasing size="1em" aria-hidden="true" />
                        </div>
                      </>
                    )}
                    {selected === title && (
                      <div className="selected-check">
                        <Icon name="check" size={14} />
                      </div>
                    )}
                  </div>
                  <b>{title}</b>
                  <small>{desc}</small>
                </button>
              ))}
            </div>
          </section>
          <aside className="setup-card">
            <h2>Name your board</h2>
            <label>
              BOARD NAME
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Biology exam review"
                onKeyDown={(e) => e.key === "Enter" && create()}
                disabled={busy}
              />
            </label>
            <SpaceInvite />
            <button
              className="coral-btn"
              disabled={busy}
              onClick={create}
              style={{ opacity: busy ? 0.7 : 1, cursor: busy ? "not-allowed" : "pointer" }}
            >
              {busy ? (
                <>
                  Creating board…
                  <span
                    style={{
                      display: "inline-block",
                      width: 14,
                      height: 14,
                      border: "2px solid currentColor",
                      borderTopColor: "transparent",
                      borderRadius: "50%",
                      animation: "spin .7s linear infinite",
                      marginLeft: 8,
                    }}
                  />
                </>
              ) : (
                <>
                  Create board <Icon name="arrow" />
                </>
              )}
            </button>
          </aside>
        </div>
      </main>
    </div>
  )
}
