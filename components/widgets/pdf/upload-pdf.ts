import { MAX_PDF_BYTES, MAX_PDF_MB, PDF_CONTENT_TYPE } from "@/lib/pdf-constants"
import { uploadBoardFile } from "../upload-board-file"

export type UploadedPdf = Awaited<ReturnType<typeof uploadBoardFile>>

// Keep a short-lived handoff from the upload to the viewer on this tab.
let latestUpload: { fileId: string; file: File } | undefined

export function isPdf(file: File) {
  return file.type === PDF_CONTENT_TYPE || file.name.toLowerCase().endsWith(".pdf")
}

export async function uploadPdf(boardId: string, file: File): Promise<UploadedPdf> {
  if (!isPdf(file)) throw new Error("Choose a PDF file.")
  if (file.size === 0 || file.size > MAX_PDF_BYTES)
    throw new Error(`Choose a PDF between 1 byte and ${MAX_PDF_MB} MB.`)
  const uploaded = await uploadBoardFile(boardId, file, PDF_CONTENT_TYPE)
  const local = { fileId: uploaded.fileId, file }
  latestUpload = local
  setTimeout(() => {
    if (latestUpload === local) latestUpload = undefined
  }, 30_000)
  return uploaded
}

export async function readFreshPdf(fileId: string, signal: AbortSignal) {
  const local = latestUpload
  if (local?.fileId !== fileId) return null
  const buffer = await local.file.arrayBuffer().catch(() => null)
  signal.throwIfAborted()
  if (latestUpload === local) latestUpload = undefined
  return buffer
}
