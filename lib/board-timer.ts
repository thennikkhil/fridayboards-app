export type TimerMode = "stopwatch" | "countdown" | "focus"
export type FocusPhase = "focus" | "break"

export type BoardTimerState = {
  mode: TimerMode
  phase: FocusPhase
  startedAt: number | null
  elapsedMs: number
  countdownSeconds: number
  focusSeconds: number
  breakSeconds: number
}

export const DEFAULT_BOARD_TIMER: BoardTimerState = {
  mode: "countdown",
  phase: "focus",
  startedAt: null,
  elapsedMs: 0,
  countdownSeconds: 5 * 60,
  focusSeconds: 25 * 60,
  breakSeconds: 5 * 60,
}

export function timerDurationKey(timer: BoardTimerState) {
  if (timer.mode === "countdown") return "countdownSeconds"
  return timer.phase === "break" ? "breakSeconds" : "focusSeconds"
}

export function readBoardTimer(timer: BoardTimerState, now: number) {
  const elapsedMs =
    timer.elapsedMs + (timer.startedAt === null ? 0 : Math.max(0, now - timer.startedAt))
  const remainingMs =
    timer.mode === "stopwatch"
      ? null
      : Math.max(0, timer[timerDurationKey(timer)] * 1000 - elapsedMs)
  const finished = remainingMs === 0
  return {
    elapsedMs,
    finished,
    running: timer.startedAt !== null && !finished,
    seconds: remainingMs === null ? Math.floor(elapsedMs / 1000) : Math.ceil(remainingMs / 1000),
  }
}

export function toggleBoardTimer(timer: BoardTimerState, now: number) {
  const reading = readBoardTimer(timer, now)
  if (reading.running) return { ...timer, startedAt: null, elapsedMs: reading.elapsedMs }
  return { ...timer, startedAt: now, elapsedMs: reading.finished ? 0 : timer.elapsedMs }
}

export function parseTimerDuration(value: string) {
  const match = /^(\d{1,3})(?::([0-5]\d))?$/.exec(value.trim())
  if (!match) return null
  const seconds = Number(match[1]) * 60 + Number(match[2] ?? 0)
  return seconds > 0 ? seconds : null
}

export function formatTimerClock(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const mins = Math.floor(seconds / 60) % 60
  const secs = String(seconds % 60).padStart(2, "0")
  return hours
    ? `${hours}:${String(mins).padStart(2, "0")}:${secs}`
    : `${String(mins).padStart(2, "0")}:${secs}`
}
