import { BOARD_FILE_EXTENSIONS, type BoardFileType } from "@/lib/board-file-types"

async function readError(response: Response) {
  const data = await response.json().catch(() => null)
  return data?.error ?? `Request failed (${response.status}).`
}

export async function uploadBoardFile(boardId: string, file: File, contentType: BoardFileType) {
  const fileName =
    file.name.trim().slice(0, 200) || `Untitled.${BOARD_FILE_EXTENSIONS[contentType]}`
  const init = await fetch("/api/files/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ boardId, fileName, sizeBytes: file.size, contentType }),
  })
  if (!init.ok) throw new Error(await readError(init))
  const { fileId, uploadUrl } = (await init.json()) as { fileId: string; uploadUrl: string }

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  })
  if (!put.ok) throw new Error(`Storage rejected the upload (${put.status}).`)

  const confirmation = await fetch(`/api/files/${fileId}/confirm`, { method: "POST" })
  if (!confirmation.ok) throw new Error(await readError(confirmation))
  return { fileId, fileName }
}
