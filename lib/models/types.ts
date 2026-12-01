import type { Types } from "mongoose"
import type { SpaceIcon } from "@/lib/space-icons"

/** Stored shapes shared by Mongoose models and lean queries. */
export type BoardDoc = {
  _id: Types.ObjectId
  workspaceId: string
  ownerId: string
  title: string
  template: string
  collaboratorIds?: string[]
  inviteCode?: string
  deletedAt?: Date
  thumbnailData?: string
  thumbnailVersion?: string
  updatedAt: Date
}
export type MembershipDoc = { workspaceId: string; userId: string; role: "owner" | "member" }
export type WorkspaceDoc = {
  _id: Types.ObjectId
  name: string
  ownerId: string
  inviteCode: string
  deletedAt?: Date
  icon?: SpaceIcon
}

export type FavoriteDoc = { userId: string; boardId: string }
export type YouTubeResult = { id: string; title: string; thumb: string; channel: string }
export type YouTubeCacheDoc = {
  query: string
  results: YouTubeResult[]
  resultLimit?: number
  expiresAt: Date
}
