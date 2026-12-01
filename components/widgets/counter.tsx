"use client"
import { useState } from "react"
import { Minus, Plus } from "lucide-react"
import type { WidgetProps } from "./registry"

export function Counter({ data, updateData }: WidgetProps) {
  const [step, setStep] = useState(1) // LOCAL state: only this browser sees it
  const count = Number(data.count ?? 0) // SHARED state: lives in Liveblocks
  return (
    <div className="board-counter">
      <input
        value={data.label ?? ""}
        aria-label="Counter label"
        placeholder="What are we counting?"
        onChange={(e) => updateData({ label: e.target.value })}
      />
      <output aria-label="Count">{count}</output>
      <div className="board-counter-controls">
        <button
          type="button"
          aria-label={`Decrease by ${step}`}
          onClick={() => updateData({ count: count - step })}
        >
          <Minus size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="board-counter-increase"
          aria-label={`Increase by ${step}`}
          onClick={() => updateData({ count: count + step })}
        >
          <Plus size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          title="Step size (only you see this)"
          aria-label={`Change step size. Current step: ${step}`}
          onClick={() => setStep((s) => (s === 1 ? 5 : s === 5 ? 10 : 1))}
        >
          ×{step}
        </button>
      </div>
    </div>
  )
}
