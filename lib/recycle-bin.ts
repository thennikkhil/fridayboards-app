const DAY_MS = 24 * 60 * 60 * 1000
export const RECYCLE_BIN_DAYS = 30

export function recycleBinCutoff(now = Date.now()) {
  return new Date(now - RECYCLE_BIN_DAYS * DAY_MS)
}

export function daysUntilPurge(deletedAt: Date, now: number) {
  return Math.max(0, Math.ceil((deletedAt.getTime() + RECYCLE_BIN_DAYS * DAY_MS - now) / DAY_MS))
}

export type RecycleBinItem = {
  id: string
  kind: "board" | "space"
  title: string
  spaceName?: string
  daysLeft: number
}
