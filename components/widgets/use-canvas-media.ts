"use client"

import { useLatest } from "@/lib/utils/use-latest"
import { useEffect, useState, type DragEvent, type RefObject } from "react"
import { toast } from "sonner"
import { BOARD_FILE_EXTENSIONS, isBoardImage, MAX_IMAGE_BYTES } from "@/lib/board-file-types"
import { isFromWidgetBody } from "@/lib/utils/widget-events"
import { uploadBoardFile } from "./upload-board-file"
import { PDF_DEFAULT_SIZE, useInsertPdfWidget } from "./pdf/use-insert-pdf-widget"
import { isPdf, uploadPdf } from "./pdf/upload-pdf"

type Point = { x: number; y: number }
type ImageInsert = { fileId: string; fileName: string; w: number; h: number }

function browserImageUrl(data: DataTransfer) {
  const html = data.getData("text/html")
  let source = ""
  if (html) {
    const template = document.createElement("template")
    template.innerHTML = html
    source = template.content.querySelector("img[src]")?.getAttribute("src") ?? ""
  }
  const link = data
    .getData("text/uri-list")
    .split(/\r?\n/)
    .find((line) => line && !line.startsWith("#"))
  const text = data.getData("text/plain").trim()
  for (const candidate of [
    source,
    link,
    /\.(?:png|jpe?g|webp|gif)(?:[?#].*)?$/i.test(text) ? text : null,
  ]) {
    if (!candidate) continue
    try {
      const url = new URL(candidate)
      if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password)
        return url.href
    } catch {
      continue
    }
  }
  return null
}

function transferredFiles(data: DataTransfer) {
  const files = Array.from(data.files)
  return files.length
    ? files
    : Array.from(data.items).flatMap((item) => {
        const file = item.kind === "file" ? item.getAsFile() : null
        return file ? [file] : []
      })
}

async function fetchWebImage(url: string) {
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(15_000),
  }).catch(() => {
    throw new Error(
      "This site blocks direct image imports. Copy the image itself or save it and drop the file here.",
    )
  })
  const type = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() ?? ""
  if (!response.ok || !response.body || !isBoardImage(type)) {
    await response.body?.cancel()
    throw new Error("This link didn’t return a supported image.")
  }
  if (Number(response.headers.get("Content-Length")) > MAX_IMAGE_BYTES) {
    await response.body.cancel()
    throw new Error("Images must be 12 MB or smaller.")
  }

  const reader = response.body.getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > MAX_IMAGE_BYTES) {
        await reader.cancel()
        throw new Error("Images must be 12 MB or smaller.")
      }
      parts.push(new Uint8Array(value))
    }
  } finally {
    reader.releaseLock()
  }
  return new File(parts, `Web image.${BOARD_FILE_EXTENSIONS[type]}`, { type })
}

export function useCanvasMedia({
  canvasRef,
  camera,
  boardId,
  userId,
  onImage,
}: {
  canvasRef: RefObject<HTMLElement | null>
  camera: { x: number; y: number; s: number }
  boardId: string
  userId: string
  onImage: (image: ImageInsert, at: Point) => void
}) {
  const [isOver, setIsOver] = useState(false)
  const insertPdf = useInsertPdfWidget()

  function toWorld(point: Point) {
    return { x: (point.x - camera.x) / camera.s, y: (point.y - camera.y) / camera.s }
  }

  async function addImage(input: File | string, at: Point) {
    const file = typeof input === "string" ? await fetchWebImage(input) : input
    if (!isBoardImage(file.type)) throw new Error("Choose a JPG, PNG, WebP, or GIF image.")
    if (!file.size || file.size > MAX_IMAGE_BYTES)
      throw new Error("Choose an image between 1 byte and 12 MB.")

    const bitmap = await createImageBitmap(file).catch(() => {
      throw new Error("This image couldn’t be opened.")
    })
    const scale = Math.min(1, 440 / bitmap.width, 340 / bitmap.height)
    const w = bitmap.width * scale
    const h = bitmap.height * scale
    bitmap.close()
    const uploaded = await uploadBoardFile(boardId, file, file.type)
    if (canvasRef.current) onImage({ ...uploaded, w, h }, at)
  }

  async function addPdf(file: File, at: Point) {
    const pdf = await uploadPdf(boardId, file)
    if (canvasRef.current) insertPdf(pdf, at, userId)
  }

  async function notifyUpload(file: File | string, upload: () => Promise<void>) {
    const name = typeof file === "string" ? "Image" : file.name
    const notice = toast.loading(`Adding ${name}…`)
    try {
      await upload()
      toast.success(`${name} added`, { id: notice })
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Couldn’t add file.", { id: notice })
    }
  }

  function canvasCenter() {
    const canvas = canvasRef.current
    if (!canvas) throw new Error("The board is unavailable.")
    return toWorld({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 })
  }

  async function uploadAtCenter(kind: "image" | "pdf", file: File, index: number) {
    const at = canvasCenter()
    if (kind === "pdf") {
      await addPdf(file, { x: at.x - PDF_DEFAULT_SIZE.w / 2, y: at.y - PDF_DEFAULT_SIZE.h / 2 })
    } else {
      await addImage(file, { x: at.x + index * 24, y: at.y + index * 24 })
    }
  }

  function addImages(files: (File | string)[]) {
    const at = canvasCenter()
    files.forEach((file, i) => {
      void notifyUpload(file, () => addImage(file, { x: at.x + i * 24, y: at.y + i * 24 }))
    })
  }

  const pasteRef = useLatest(addImages)

  useEffect(() => {
    function paste(event: ClipboardEvent) {
      if (
        event.defaultPrevented ||
        !event.clipboardData ||
        isFromWidgetBody(event) ||
        document.querySelector("dialog:modal")
      )
        return
      if (
        event.target instanceof Element &&
        event.target.closest(
          "input, textarea, select, [contenteditable]:not([contenteditable=false])",
        )
      )
        return
      const images = transferredFiles(event.clipboardData).filter((file) =>
        file.type.startsWith("image/"),
      )
      const url = images.length ? null : browserImageUrl(event.clipboardData)
      if (!images.length && !url) return
      event.preventDefault()
      pasteRef.current(url ? [url] : images)
    }
    window.addEventListener("paste", paste)
    return () => window.removeEventListener("paste", paste)
  }, [pasteRef])

  function onDragOver(event: DragEvent<HTMLElement>) {
    if (
      !event.dataTransfer.types.some(
        (type) =>
          type === "Files" ||
          type === "text/uri-list" ||
          type === "text/html" ||
          type === "text/plain",
      )
    )
      return
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
    setIsOver(true)
  }

  function onDragLeave(event: DragEvent<HTMLElement>) {
    if (
      !(event.relatedTarget instanceof Node) ||
      !event.currentTarget.contains(event.relatedTarget)
    )
      setIsOver(false)
  }

  async function onDrop(event: DragEvent<HTMLElement>) {
    setIsOver(false)
    const data = event.dataTransfer
    const files = transferredFiles(data)
    const url = files.length ? null : browserImageUrl(data)
    if (!files.length && !url) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    const at = toWorld({ x: event.clientX - rect.left, y: event.clientY - rect.top })
    if (url) return notifyUpload(url, () => addImage(url, at))

    const supported = files.filter((file) => file.type.startsWith("image/") || isPdf(file))
    if (!supported.length) {
      toast.error("Drop an image or PDF to add it to the board.")
      return
    }
    for (const [i, file] of supported.entries()) {
      const point = { x: at.x + i * 32, y: at.y + i * 32 }
      if (isPdf(file)) {
        await notifyUpload(file, () =>
          addPdf(file, { x: point.x - PDF_DEFAULT_SIZE.w / 2, y: point.y - 24 }),
        )
      } else {
        await notifyUpload(file, () => addImage(file, point))
      }
    }
  }

  return { isOver, uploadAtCenter, onDragOver, onDragLeave, onDrop }
}
