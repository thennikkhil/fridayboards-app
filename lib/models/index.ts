import mongoose, { Schema, models, model } from "mongoose"
import { spaceIcons } from "@/lib/space-icons"

import type { WorkspaceDoc, MembershipDoc, BoardDoc, FavoriteDoc, YouTubeCacheDoc } from "./types"

const opts = { timestamps: true }

const workspaceSchema = new Schema<WorkspaceDoc>(
  {
    name: { type: String, required: true },
    ownerId: { type: String, required: true },
    inviteCode: { type: String, required: true, unique: true },
    icon: { type: String, enum: spaceIcons },
    deletedAt: Date,
  },
  opts,
)
const membershipSchema = new Schema<MembershipDoc>(
  {
    workspaceId: { type: String, required: true },
    userId: { type: String, required: true, index: true },
    role: { type: String, enum: ["owner", "member"], default: "member" },
  },
  opts,
)
workspaceSchema.index({ deletedAt: 1 })
membershipSchema.index({ workspaceId: 1, userId: 1 }, { unique: true })

const boardSchema = new Schema<BoardDoc>(
  {
    workspaceId: { type: String, required: true },
    title: { type: String, required: true },
    ownerId: { type: String, required: true },
    template: { type: String, default: "Blank canvas" },
    thumbnailData: { type: String, select: false },
    thumbnailVersion: String,
    inviteCode: { type: String, select: false },
    collaboratorIds: { type: [String], default: undefined },
    leftByUserIds: { type: [String], default: undefined },
    deletedAt: Date,
  },
  opts,
)
boardSchema.index({ workspaceId: 1, updatedAt: -1 })
boardSchema.index({ title: "text" })
boardSchema.index({ deletedAt: 1 })
boardSchema.index({ inviteCode: 1 }, { unique: true, sparse: true })
boardSchema.index({ collaboratorIds: 1, updatedAt: -1 })

// Hot reload keeps old Mongoose models, so rebuild stale schemas.
if (
  models.Board &&
  (!models.Board.schema.path("deletedAt") ||
    !models.Board.schema.path("collaboratorIds") ||
    !models.Board.schema.path("leftByUserIds"))
) {
  mongoose.deleteModel("Board")
}

const favoriteSchema = new Schema<FavoriteDoc>(
  { userId: { type: String, required: true }, boardId: { type: String, required: true } },
  opts,
)
favoriteSchema.index({ userId: 1, boardId: 1 }, { unique: true })

export const Workspace =
  (models.Workspace as mongoose.Model<WorkspaceDoc> | undefined) ||
  model<WorkspaceDoc>("Workspace", workspaceSchema)
export const Membership =
  (models.Membership as mongoose.Model<MembershipDoc> | undefined) ||
  model<MembershipDoc>("Membership", membershipSchema)
export const Board =
  (models.Board as mongoose.Model<BoardDoc> | undefined) || model<BoardDoc>("Board", boardSchema)
export const Favorite =
  (models.Favorite as mongoose.Model<FavoriteDoc> | undefined) ||
  model<FavoriteDoc>("Favorite", favoriteSchema)
export { FileModel } from "./file"

const ytCacheSchema = new Schema<YouTubeCacheDoc>(
  {
    query: { type: String, required: true, unique: true },
    results: {
      type: [{ _id: false, id: String, title: String, thumb: String, channel: String }],
      default: [],
    },
    resultLimit: Number,
    expiresAt: { type: Date, required: true },
  },
  opts,
)
ytCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
if (models.YtCache && !models.YtCache.schema.path("resultLimit")) {
  mongoose.deleteModel("YtCache")
}
export const YtCache =
  (models.YtCache as mongoose.Model<YouTubeCacheDoc> | undefined) ||
  model<YouTubeCacheDoc>("YtCache", ytCacheSchema)
