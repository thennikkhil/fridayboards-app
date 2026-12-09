import { afterEach, expect, it, vi } from "vitest"
import { readFreshPdf, uploadPdf } from "../components/widgets/pdf/upload-pdf"
import { uploadBoardFile } from "../components/widgets/upload-board-file"

vi.mock("../components/widgets/upload-board-file", () => ({ uploadBoardFile: vi.fn() }))

afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
})

it("opens a confirmed PDF from the local file once, without crossing file IDs", async () => {
  vi.useFakeTimers()
  const signal = new AbortController().signal
  const file = new File(["%PDF-1.7"], "example.pdf", { type: "application/pdf" })
  vi.mocked(uploadBoardFile).mockResolvedValueOnce({ fileId: "pdf-1", fileName: file.name })
  await uploadPdf("board", file)

  expect(await readFreshPdf("unrelated-pdf", signal)).toBeNull()
  const abort = new AbortController()
  abort.abort()
  await expect(readFreshPdf("pdf-1", abort.signal)).rejects.toHaveProperty("name", "AbortError")
  expect(new TextDecoder().decode((await readFreshPdf("pdf-1", signal))!)).toBe("%PDF-1.7")
  expect(await readFreshPdf("pdf-1", signal)).toBeNull()
})

it("expires the handoff and never publishes a PDF after a failed upload", async () => {
  vi.useFakeTimers()
  const signal = new AbortController().signal
  const file = new File(["%PDF-1.7"], "example.pdf", { type: "application/pdf" })
  vi.mocked(uploadBoardFile)
    .mockRejectedValueOnce(new Error("Storage rejected the upload."))
    .mockResolvedValueOnce({ fileId: "pdf-2", fileName: file.name })

  await expect(uploadPdf("board", file)).rejects.toThrow("Storage rejected the upload.")
  expect(await readFreshPdf("pdf-2", signal)).toBeNull()
  await uploadPdf("board", file)
  vi.advanceTimersByTime(30_000)
  expect(await readFreshPdf("pdf-2", signal)).toBeNull()
})
