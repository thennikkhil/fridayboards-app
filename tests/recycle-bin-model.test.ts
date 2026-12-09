import mongoose from "mongoose"
import { expect, it, vi } from "vitest"

it("persists the deletion timestamp after reloading a previously compiled Board model", async () => {
  const oldBoard = mongoose.model(
    "Board",
    new mongoose.Schema({ title: String }, { timestamps: true }),
  )
  const { Board } = await import("@/lib/models")
  expect(Board).not.toBe(oldBoard)

  const write = vi.spyOn(Board.collection, "updateOne").mockResolvedValue({
    acknowledged: true,
    matchedCount: 1,
    modifiedCount: 1,
    upsertedCount: 0,
    upsertedId: null,
  })
  const id = new mongoose.Types.ObjectId()
  const deletedAt = new Date("2026-12-01T00:00:00Z")

  try {
    await Board.updateOne(
      { _id: id, deletedAt: null },
      { $set: { deletedAt } },
      { strict: "throw" },
    )
    expect(write).toHaveBeenCalledWith(
      { _id: id, deletedAt: null },
      expect.objectContaining({ $set: expect.objectContaining({ deletedAt }) }),
      expect.any(Object),
    )
  } finally {
    write.mockRestore()
  }
})
