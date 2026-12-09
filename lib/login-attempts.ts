import { createHash } from "node:crypto"
import { mongoClient } from "./db"

const maxFailures = 5
const lockDuration = 24 * 60 * 60 * 1000

interface LoginAttempts {
  _id: string
  failures: number
  lockedUntil: Date | null
}

function collection() {
  return mongoClient().db().collection<LoginAttempts>("loginAttempts")
}

function key(email: string) {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
}

export async function isLoginLocked(email: string) {
  return !!(await collection().findOne({
    _id: key(email),
    $expr: { $gt: ["$lockedUntil", "$$NOW"] },
  }))
}

// Update both fields atomically so concurrent failures share one fixed lock deadline.
export async function recordLoginFailure(email: string) {
  const locked = { $gt: ["$lockedUntil", "$$NOW"] }
  const failures = { $cond: ["$lockedUntil", 1, { $add: [{ $ifNull: ["$failures", 0] }, 1] }] }
  const state = await collection().findOneAndUpdate(
    { _id: key(email) },
    [
      { $set: { failures: { $cond: [locked, "$failures", failures] } } },
      {
        $set: {
          lockedUntil: {
            $cond: [
              locked,
              "$lockedUntil",
              {
                $cond: [
                  { $gte: ["$failures", maxFailures] },
                  { $add: ["$$NOW", lockDuration] },
                  null,
                ],
              },
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: "after" },
  )
  return !!state?.lockedUntil
}

export async function acceptCorrectPassword(email: string) {
  // A concurrent fifth failure may have locked the account during password verification.
  const state = await collection().findOneAndUpdate(
    { _id: key(email) },
    [
      {
        $replaceWith: {
          $cond: [
            { $gt: ["$lockedUntil", "$$NOW"] },
            "$$ROOT",
            { _id: "$_id", failures: 0, lockedUntil: null },
          ],
        },
      },
    ],
    { returnDocument: "after" },
  )
  return !state?.lockedUntil
}
