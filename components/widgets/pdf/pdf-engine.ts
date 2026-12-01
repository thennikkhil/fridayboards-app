"use client"

import { useEffect } from "react"
import { localEngine } from "@embedpdf/engine"

export const pdfEngine = localEngine()

export function PdfEngineWarmup() {
  useEffect(() => {
    pdfEngine.warmup()
  }, [])
  return null
}
