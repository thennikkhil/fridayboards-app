import { describe, expect, it } from "vitest"
import {
  DEFAULT_BOARD_TIMER,
  formatTimerClock,
  parseTimerDuration,
  readBoardTimer,
  toggleBoardTimer,
} from "../lib/board-timer"

describe("board timer", () => {
  it("uses the saved countdown deadline and can restart after expiry", () => {
    const started = toggleBoardTimer({ ...DEFAULT_BOARD_TIMER, countdownSeconds: 10 }, 1_000)

    expect(readBoardTimer(started, 10_999)).toMatchObject({ seconds: 1, running: true })
    expect(readBoardTimer(started, 90_000)).toMatchObject({
      seconds: 0,
      running: false,
      finished: true,
    })
    expect(readBoardTimer(toggleBoardTimer(started, 90_000), 90_000)).toMatchObject({
      seconds: 10,
      running: true,
    })
  })

  it("preserves partial seconds across a stopwatch pause and resume", () => {
    const started = toggleBoardTimer({ ...DEFAULT_BOARD_TIMER, mode: "stopwatch" }, 1_000)
    const paused = toggleBoardTimer(started, 2_500)
    const resumed = toggleBoardTimer(paused, 10_000)

    expect(readBoardTimer(paused, 10_000)).toMatchObject({
      seconds: 1,
      elapsedMs: 1_500,
      running: false,
    })
    expect(readBoardTimer(resumed, 10_500)).toMatchObject({
      seconds: 2,
      running: true,
      finished: false,
    })
    expect(formatTimerClock(3_665)).toBe("1:01:05")
  })

  it("uses a separate duration for the break", () => {
    const focus = { ...DEFAULT_BOARD_TIMER, mode: "focus" as const }
    expect(readBoardTimer(focus, 1_000).seconds).toBe(25 * 60)
    expect(readBoardTimer({ ...focus, phase: "break" }, 1_000).seconds).toBe(5 * 60)
  })

  it("accepts minutes and seconds and rejects invalid or zero durations", () => {
    expect(parseTimerDuration("5")).toBe(300)
    expect(parseTimerDuration("0:30")).toBe(30)
    expect(parseTimerDuration("0:00")).toBeNull()
    expect(parseTimerDuration("1:60")).toBeNull()
    expect(parseTimerDuration("-5")).toBeNull()
  })
})
