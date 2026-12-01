"use client"

import { toast } from "sonner"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { LayoutDashboard, RotateCcw, Trash2 } from "lucide-react"
import { restoreBoard, restoreSpace } from "@/app/actions"
import { RECYCLE_BIN_DAYS, type RecycleBinItem } from "@/lib/recycle-bin"
import { Icon } from "./ui-kit"

export function RecycleBin({ items, query }: { items: RecycleBinItem[]; query: string }) {
  const router = useRouter()
  const [restoring, setRestoring] = useState<string | null>(null)
  const [message, setMessage] = useState("")
  const visible = items.filter((item) =>
    item.title.toLowerCase().includes(query.trim().toLowerCase()),
  )

  async function restore(item: RecycleBinItem) {
    setRestoring(item.id)
    setMessage("")
    try {
      await (item.kind === "space" ? restoreSpace(item.id) : restoreBoard(item.id))
      setMessage(`Restored “${item.title}”.`)
    } catch {
      toast.error(
        `Couldn’t restore “${item.title}”. It may have expired or your access may have changed.`,
      )
    } finally {
      router.refresh()
      setRestoring(null)
    }
  }

  return (
    <div className="recycle-bin">
      <p>Deleted boards and spaces can be restored for {RECYCLE_BIN_DAYS} days.</p>
      {visible.length > 0 ? (
        <ul>
          {visible.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <span className="recycle-bin-icon" aria-hidden="true">
                {item.kind === "space" ? (
                  <LayoutDashboard size={19} />
                ) : (
                  <Icon name="board" size={19} />
                )}
              </span>
              <div className="recycle-bin-item">
                <strong>{item.title}</strong>
                <small>
                  {item.kind === "space" ? "Space" : "Board"}
                  {item.spaceName && ` · ${item.spaceName}`}
                  {" · "}
                  {item.daysLeft} {item.daysLeft === 1 ? "day" : "days"} left
                </small>
              </div>
              <button
                type="button"
                className="space-setting-button"
                disabled={restoring !== null}
                onClick={() => void restore(item)}
              >
                <RotateCcw size={15} aria-hidden="true" />{" "}
                {restoring === item.id ? "Restoring…" : "Restore"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="recycle-bin-empty">
          <Trash2 size={24} aria-hidden="true" />
          <p>
            {items.length ? "No deleted items match your search." : "Your Recycle Bin is empty."}
          </p>
        </div>
      )}
      <p role="status">{message}</p>
    </div>
  )
}
