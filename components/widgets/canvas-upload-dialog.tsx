"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import dynamic from "next/dynamic"
import { FileText, ImagePlus, Upload, X } from "lucide-react"
import { IMAGE_TYPES, isBoardImage, MAX_IMAGE_BYTES } from "@/lib/board-file-types"
import { MAX_PDF_BYTES, MAX_PDF_MB, PDF_CONTENT_TYPE } from "@/lib/pdf-constants"
import { isPdf as isPdfFile } from "./pdf/upload-pdf"

// Keep the engine's native Node fallback out of the board's SSR bundle.
const PdfEngineWarmup = dynamic(
  () => import("./pdf/pdf-engine").then((mod) => mod.PdfEngineWarmup),
  { ssr: false },
)

export type UploadKind = "image" | "pdf"

export function CanvasUploadDialog({
  kind,
  onClose,
  onUpload,
}: {
  kind: UploadKind
  onClose: () => void
  onUpload: (file: File, index: number) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const title = useId()
  const formats = useId()
  const [files, setFiles] = useState<{ file: File; index: number }[]>([])
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState("")
  useErrorToast(error)
  const isPdf = kind === "pdf"
  const FileIcon = isPdf ? FileText : ImagePlus

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  function select(selection: FileList) {
    if (busy.current || !selection.length) return
    const next = Array.from(selection)
    const invalid = next.find((file) => (isPdf ? !isPdfFile(file) : !isBoardImage(file.type)))
    setError("")
    setFiles([])
    if (isPdf && next.length > 1) return setError("Choose one PDF at a time.")
    if (invalid)
      return setError(isPdf ? "Choose a PDF file." : "Choose JPG, PNG, WebP, or GIF images.")
    const tooLarge = next.find((file) => file.size > (isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES))
    if (tooLarge)
      return setError(`${tooLarge.name} exceeds the ${isPdf ? MAX_PDF_MB : 12} MB limit.`)
    const empty = next.find((file) => file.size === 0)
    if (empty) return setError(`${empty.name} is empty.`)
    setFiles(next.map((file, index) => ({ file, index })))
  }

  async function submit() {
    if (busy.current || !files.length) return
    busy.current = true
    setUploading(true)
    setError("")
    const remaining = [...files]
    try {
      for (const { file, index } of files) {
        await onUpload(file, index)
        remaining.shift()
      }
      dialog.current?.close()
    } catch (cause: unknown) {
      setFiles(remaining)
      setError(
        cause instanceof TypeError
          ? "Couldn’t reach file storage. Check your connection and try again."
          : cause instanceof Error
            ? cause.message
            : "Upload failed. Try again.",
      )
    } finally {
      busy.current = false
      setUploading(false)
    }
  }

  return createPortal(
    <dialog
      ref={dialog}
      className="profile-dialog canvas-upload-dialog"
      aria-labelledby={title}
      aria-describedby={formats}
      data-canvas-ignore=""
      onClose={onClose}
      onCancel={(event) => {
        if (busy.current) event.preventDefault()
      }}
      onClick={(event) => {
        if (!busy.current && event.target === event.currentTarget) event.currentTarget.close()
      }}
      onDragOver={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onDragLeave={(event) => event.stopPropagation()}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      <form
        className="canvas-upload-content"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {isPdf && <PdfEngineWarmup />}
        <header>
          <h2 id={title}>{isPdf ? "Upload PDF" : "Upload images"}</h2>
          <button
            className="thumbnail-close"
            type="button"
            aria-label="Close upload"
            disabled={uploading}
            onClick={() => dialog.current?.close()}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <p id={formats} className="thumbnail-formats">
          {isPdf ? `PDF · Up to ${MAX_PDF_MB} MB` : "JPG, PNG, WebP, or GIF · Up to 12 MB each"}
        </p>
        <input
          ref={input}
          type="file"
          hidden
          accept={isPdf ? `${PDF_CONTENT_TYPE},.pdf` : IMAGE_TYPES.join(",")}
          multiple={!isPdf}
          onChange={(event) => {
            if (event.currentTarget.files) select(event.currentTarget.files)
            event.currentTarget.value = ""
          }}
        />
        <div
          className="canvas-upload-drop"
          data-dragging={dragging}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return
            event.preventDefault()
            event.dataTransfer.dropEffect = busy.current ? "none" : "copy"
            if (!busy.current) setDragging(true)
          }}
          onDragLeave={(event) => {
            if (
              !(event.relatedTarget instanceof Node) ||
              !event.currentTarget.contains(event.relatedTarget)
            )
              setDragging(false)
          }}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            select(event.dataTransfer.files)
          }}
        >
          <FileIcon size={23} aria-hidden="true" />
          <button
            className="thumbnail-secondary"
            type="button"
            autoFocus
            disabled={uploading}
            onClick={() => input.current?.click()}
          >
            {files.length ? "Change selection" : isPdf ? "Choose PDF" : "Choose images"}
          </button>
          <p>{isPdf ? "or drop a PDF here" : "or drop images here"}</p>
        </div>
        {files.length > 0 && (
          <ul className="canvas-upload-files" aria-label="Selected files">
            {files.map(({ file, index }) => (
              <li key={index}>
                <FileIcon size={15} aria-hidden="true" />
                <span title={file.name}>{file.name}</span>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className="thumbnail-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          {uploading && (
            <span className="thumbnail-formats" role="status">
              Uploading…
            </span>
          )}
          <button
            className="ink-btn small"
            type="submit"
            disabled={uploading || files.length === 0}
          >
            <Upload size={14} aria-hidden="true" />{" "}
            {isPdf ? "Add PDF" : files.length > 1 ? "Add images" : "Add image"}
          </button>
        </footer>
      </form>
    </dialog>,
    document.body,
  )
}
