import { useEffect, useRef, useState } from "react"

export function usePointerFrame<T>(apply: (sample: T) => void) {
  const applyRef = useRef(apply)
  applyRef.current = apply
  const [queue] = useState(() => {
    let frame: number | null = null
    let latest: T | undefined

    function cancel() {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
      latest = undefined
    }

    function flush() {
      const sample = latest
      cancel()
      if (sample !== undefined) applyRef.current(sample)
    }

    return {
      push(sample: T) {
        latest = sample
        if (frame === null) frame = requestAnimationFrame(flush)
      },
      flush,
      cancel,
    }
  })
  useEffect(() => queue.cancel, [queue])
  return queue
}
