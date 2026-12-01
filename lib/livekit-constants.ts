export const MAX_CALL_PARTICIPANTS = 8

export const ROOM_ID_REGEX = /^[A-Za-z0-9_-]{16,64}$/

export function newRoomId(): string {
  return crypto.randomUUID().replace(/-/g, "")
}
