"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import { useEffect, useId, useRef, useState } from "react"
import { Upload, X } from "lucide-react"
import { updateBoardThumbnail } from "@/app/actions"

const types = ["image/jpeg", "image/png", "image/webp"]
const inputLimit = 12 * 1024 * 1024
const uploadLimit = 200 * 1024
const width = 640
const height = 360
const center = { x: 0.5, y: 0.5 }

function imageSize(image: ImageBitmap) {
  const scale = Math.max(width / image.width, height / image.height)
  return { width: image.width * scale, height: image.height * scale }
}

function drawThumbnail(canvas: HTMLCanvasElement, image: ImageBitmap, position: typeof center) {
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Image processing is unavailable")
  const size = imageSize(image)
  context.clearRect(0, 0, width, height)
  context.drawImage(
    image,
    (width - size.width) * position.x,
    (height - size.height) * position.y,
    size.width,
    size.height,
  )
}

async function encodeThumbnail(canvas: HTMLCanvasElement) {
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality),
    )
    if (blob?.type !== "image/webp") break
    if (blob.size <= uploadLimit) {
      const form = new FormData()
      form.set("thumbnail", blob, "thumbnail.webp")
      return form
    }
  }
  throw new Error("Could not encode thumbnail")
}

export function BoardThumbnailDialog({
  boardId,
  onClose,
  onSaved,
}: {
  boardId: string
  onClose: () => void
  onSaved: () => void
}) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const bitmapRef = useRef<ImageBitmap | null>(null)
  const requestRef = useRef(0)
  const savingRef = useRef(false)
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null)
  const [image, setImage] = useState<ImageBitmap | null>(null)
  const [position, setPosition] = useState(center)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  useErrorToast(error)

  useEffect(() => {
    dialogRef.current?.showModal()
    return () => {
      requestRef.current += 1
      bitmapRef.current?.close()
    }
  }, [])

  useEffect(() => {
    if (image && canvasRef.current) drawThumbnail(canvasRef.current, image, position)
  }, [image, position])

  useEffect(() => {
    if (image) canvasRef.current?.focus()
  }, [image])

  async function loadImage(files: FileList) {
    if (!files.length || savingRef.current) return
    const request = ++requestRef.current
    const file = files[0]
    setError("")
    if (file.size > inputLimit) {
      setReading(false)
      setError("This image exceeds the 12 MB limit.")
      return
    }
    if (files.length !== 1 || !types.includes(file.type)) {
      setReading(false)
      setError("Choose one JPG, JPEG, PNG, or WebP image.")
      return
    }

    setReading(true)
    try {
      const bitmap = await createImageBitmap(file)
      if (request !== requestRef.current) {
        bitmap.close()
        return
      }
      bitmapRef.current?.close()
      bitmapRef.current = bitmap
      setImage(bitmap)
      setPosition(center)
    } catch {
      if (request === requestRef.current) setError("Couldn’t open this image. Try another file.")
    } finally {
      if (request === requestRef.current) setReading(false)
    }
  }

  function moveImage(dx: number, dy: number) {
    if (!image || reading || savingRef.current) return
    const size = imageSize(image)
    setPosition((current) => ({
      x:
        size.width > width
          ? Math.min(1, Math.max(0, current.x - dx / (size.width - width)))
          : current.x,
      y:
        size.height > height
          ? Math.min(1, Math.max(0, current.y - dy / (size.height - height)))
          : current.y,
    }))
  }

  async function save() {
    const canvas = canvasRef.current
    if (!canvas || !image || reading || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setError("")
    try {
      drawThumbnail(canvas, image, position)
      await updateBoardThumbnail(boardId, await encodeThumbnail(canvas))
      onSaved()
      dialogRef.current?.close()
    } catch {
      setError("Couldn’t save this thumbnail. Try again or choose another image.")
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="profile-dialog thumbnail-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (savingRef.current) event.preventDefault()
      }}
      onClick={(event) => {
        if (!savingRef.current && event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="thumbnail-dialog-content">
        <header>
          <h2 id={titleId}>Upload thumbnail</h2>
          <button
            className="thumbnail-close"
            type="button"
            aria-label="Close thumbnail upload"
            disabled={saving}
            onClick={() => dialogRef.current?.close()}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <p className="thumbnail-formats">JPG, JPEG, PNG, or WebP · Up to 12 MB</p>
        <input
          ref={inputRef}
          type="file"
          accept={types.join(",")}
          hidden
          onChange={(event) => {
            if (event.currentTarget.files) void loadImage(event.currentTarget.files)
            event.currentTarget.value = ""
          }}
        />
        <div
          className={image ? "thumbnail-preview" : "thumbnail-drop"}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return
            event.preventDefault()
            event.dataTransfer.dropEffect = saving ? "none" : "copy"
          }}
          onDrop={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return
            event.preventDefault()
            void loadImage(event.dataTransfer.files)
          }}
        >
          {image ? (
            <canvas
              ref={canvasRef}
              width={width}
              height={height}
              tabIndex={0}
              aria-label="Thumbnail preview. Drag or use the arrow keys to position the image."
              onKeyDown={(event) => {
                const movement = {
                  ArrowLeft: [-16, 0],
                  ArrowRight: [16, 0],
                  ArrowUp: [0, -16],
                  ArrowDown: [0, 16],
                }[event.key]
                if (!movement) return
                event.preventDefault()
                moveImage(movement[0], movement[1])
              }}
              onPointerDown={(event) => {
                if (reading || saving || event.button !== 0) return
                event.currentTarget.setPointerCapture(event.pointerId)
                pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
              }}
              onPointerMove={(event) => {
                const previous = pointer.current
                if (previous?.id !== event.pointerId) return
                const rect = event.currentTarget.getBoundingClientRect()
                moveImage(
                  ((event.clientX - previous.x) * width) / rect.width,
                  ((event.clientY - previous.y) * height) / rect.height,
                )
                pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
              }}
              onLostPointerCapture={() => {
                pointer.current = null
              }}
            />
          ) : (
            <>
              <button
                className="ink-btn small"
                type="button"
                autoFocus
                disabled={reading}
                onClick={() => inputRef.current?.click()}
              >
                <Upload size={15} aria-hidden="true" /> Choose image
              </button>
              <p>or drop an image here</p>
            </>
          )}
        </div>

        {image && (
          <div className="thumbnail-tools">
            <button
              className="thumbnail-secondary"
              type="button"
              disabled={reading || saving}
              onClick={() => setPosition(center)}
            >
              Center image
            </button>
            <button
              className="thumbnail-secondary"
              type="button"
              disabled={reading || saving}
              onClick={() => inputRef.current?.click()}
            >
              Replace image
            </button>
          </div>
        )}
        {reading && (
          <p className="thumbnail-formats" role="status">
            Preparing preview…
          </p>
        )}
        {error && (
          <p className="thumbnail-error" role="alert">
            {error}
          </p>
        )}
        {image && (
          <footer>
            <button
              className="ink-btn small"
              type="button"
              disabled={reading || saving}
              onClick={() => void save()}
            >
              {saving ? "Saving…" : "Save thumbnail"}
            </button>
          </footer>
        )}
      </div>
    </dialog>
  )
}
