import { MAX_PDF_BYTES, PDF_CONTENT_TYPE } from "./pdf-constants"

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024
export const BOARD_FILE_TYPES = [PDF_CONTENT_TYPE, ...IMAGE_TYPES] as const
export type BoardFileType = (typeof BOARD_FILE_TYPES)[number]

export const BOARD_FILE_EXTENSIONS: Record<BoardFileType, string> = {
  [PDF_CONTENT_TYPE]: "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
}

export function boardFileLimit(type: BoardFileType) {
  return type === PDF_CONTENT_TYPE ? MAX_PDF_BYTES : MAX_IMAGE_BYTES
}

export function isBoardImage(type: string): type is (typeof IMAGE_TYPES)[number] {
  return IMAGE_TYPES.some((imageType) => imageType === type)
}

export function matchesBoardFileHeader(type: BoardFileType, bytes: Uint8Array) {
  const text = new TextDecoder().decode(bytes)
  switch (type) {
    case PDF_CONTENT_TYPE:
      return text.startsWith("%PDF-")
    case "image/png":
      return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)
    case "image/jpeg":
      return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    case "image/webp":
      return text.startsWith("RIFF") && new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP"
    case "image/gif":
      return text.startsWith("GIF87a") || text.startsWith("GIF89a")
    default:
      return false
  }
}
