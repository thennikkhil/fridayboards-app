"use client"

import { useEffect } from "react"
import { localEngine } from "@embedpdf/engine"

// Viewer borrows this engine. Each document still opens its own handle.
export const pdfEngine = localEngine()

export function PdfEngineWarmup() {
  useEffect(() => {
    pdfEngine.warmup()
  }, [])
  return null
}
