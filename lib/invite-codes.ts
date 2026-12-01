import { nanoid } from "nanoid"

export const BOARD_INVITE_CODE = /^[A-Za-z0-9_-]{21}$/
export const WORKSPACE_INVITE_CODE = /^space_[A-Za-z0-9_-]{21}$/

export function newWorkspaceInviteCode() {
  return `space_${nanoid()}`
}
