import type { Types } from "mongoose"
import type { SpaceIcon } from "@/lib/space-icons"

/** Shapes of lean() documents, so callers don't need `any`. */
export type BoardDoc = {
  _id: Types.ObjectId
  workspaceId: string
  ownerId: string
  title: string
  template: string
  collaboratorIds?: string[]
  thumbnailVersion?: string
  updatedAt: Date
}
export type MembershipDoc = { workspaceId: string; userId: string; role: "owner" | "member" }
export type WorkspaceDoc = {
  _id: unknown
  name: string
  ownerId: string
  inviteCode: string
  icon?: SpaceIcon
}
