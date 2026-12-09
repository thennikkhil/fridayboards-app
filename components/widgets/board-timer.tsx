"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import { useEffect, useState, type CSSProperties, type FormEvent } from "react"
import { Hourglass, Pause, Play, RotateCcw, Target, Timer } from "lucide-react"
import {
  DEFAULT_BOARD_TIMER,
  formatTimerClock,
  parseTimerDuration,
  readBoardTimer,
  timerDurationKey,
  toggleBoardTimer,
  type BoardTimerState,
  type FocusPhase,
  type TimerMode,
} from "@/lib/board-timer"
import type { WidgetProps } from "./registry"

const modes = [
  { key: "stopwatch", label: "Stopwatch", icon: Timer },
  { key: "countdown", label: "Countdown", icon: Hourglass },
  { key: "focus", label: "Focus", icon: Target },
] as const

const phases = [
  { key: "focus", label: "Focus session" },
  { key: "break", label: "Break" },
] as const

export function BoardTimer({ data, updateData }: WidgetProps) {
  const timer: BoardTimerState = data.timer ?? DEFAULT_BOARD_TIMER
  const { mode, phase, startedAt, elapsedMs } = timer
  const duration = mode === "stopwatch" ? null : timer[timerDurationKey(timer)]
  const [now, setNow] = useState(Date.now)
  const [durationDraft, setDurationDraft] = useState<{ key: string; value: string } | null>(null)
  const [error, setError] = useState("")
  useErrorToast(error)
  const reading = readBoardTimer(timer, now)
  const draftKey = `${mode}:${phase}:${duration}`
  const draft = durationDraft?.key === draftKey ? durationDraft.value : null
  const draftSeconds = draft === null ? null : parseTimerDuration(draft)
  const secondsToShow =
    startedAt === null && elapsedMs === 0 ? (draftSeconds ?? reading.seconds) : reading.seconds
  const clock = formatTimerClock(secondsToShow)

  useEffect(() => {
    if (startedAt === null) return
    const deadline = duration === null ? Infinity : startedAt + duration * 1000 - elapsedMs
    const tick = window.setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= deadline) window.clearInterval(tick)
    }, 200)
    return () => window.clearInterval(tick)
  }, [startedAt, elapsedMs, duration])

  function reset(patch: Partial<BoardTimerState> = {}) {
    setError("")
    setDurationDraft(null)
    updateData({ timer: { ...timer, ...patch, startedAt: null, elapsedMs: 0 } })
  }

  function selectMode(next: TimerMode) {
    if (!reading.running && next !== mode) reset({ mode: next })
  }

  function selectPhase(next: FocusPhase) {
    if (!reading.running && next !== phase) reset({ phase: next })
  }

  function toggle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const time = Date.now()
    let next = timer
    if (!readBoardTimer(timer, time).running && mode !== "stopwatch" && draft !== null) {
      if (draftSeconds === null) {
        setError("Enter a duration such as 5:00 or 0:30.")
        return
      }
      if (draftSeconds !== duration)
        next = { ...timer, [timerDurationKey(timer)]: draftSeconds, startedAt: null, elapsedMs: 0 }
    }
    setError("")
    setDurationDraft(null)
    setNow(time)
    updateData({ timer: toggleBoardTimer(next, time) })
  }

  return (
    <form className="board-timer" onSubmit={toggle}>
      <div className="board-timer-modes" role="group" aria-label="Timer mode">
        {modes.map(({ key, label, icon: ModeIcon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === mode}
            disabled={reading.running}
            onClick={() => selectMode(key)}
          >
            <ModeIcon size={14} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {mode === "focus" && (
        <div className="board-timer-phases" role="group" aria-label="Focus timer phase">
          {phases.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === phase}
              disabled={reading.running}
              onClick={() => selectPhase(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div
        className="board-timer-clock"
        role="timer"
        aria-label={mode === "stopwatch" ? "Elapsed time" : "Time remaining"}
      >
        <span
          className="board-timer-digits"
          style={{ "--timer-digit-width": `${145 / clock.length}cqw` } as CSSProperties}
        >
          {clock}
        </span>
      </div>
      {reading.finished && (
        <div className="board-timer-result">
          <p role="status">
            {mode === "focus"
              ? phase === "focus"
                ? "Focus session complete"
                : "Break complete"
              : "Time’s up"}
          </p>
          {mode === "focus" && (
            <button
              type="button"
              onClick={() => selectPhase(phase === "focus" ? "break" : "focus")}
            >
              {phase === "focus" ? "Switch to break" : "Switch to focus"}
            </button>
          )}
        </div>
      )}
      {duration !== null && (
        <label className="board-timer-duration">
          Duration
          <input
            aria-label="Duration in minutes and seconds"
            aria-invalid={!!error}
            disabled={reading.running}
            value={
              draft ?? `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, "0")}`
            }
            placeholder="m:ss"
            maxLength={6}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => {
              setError("")
              setDurationDraft({ key: draftKey, value: event.currentTarget.value })
            }}
          />
        </label>
      )}
      {error && (
        <p className="board-timer-error" role="alert">
          {error}
        </p>
      )}
      <div className="board-timer-actions">
        <button type="submit" className="board-timer-start">
          {reading.running ? (
            <Pause size={15} aria-hidden="true" />
          ) : (
            <Play size={15} aria-hidden="true" />
          )}
          {reading.running
            ? "Pause"
            : reading.finished
              ? "Restart"
              : elapsedMs > 0
                ? "Resume"
                : "Start"}
        </button>
        <button
          type="button"
          onClick={() => reset()}
          disabled={startedAt === null && elapsedMs === 0 && draft === null}
        >
          <RotateCcw size={15} aria-hidden="true" /> Reset
        </button>
      </div>
    </form>
  )
}
