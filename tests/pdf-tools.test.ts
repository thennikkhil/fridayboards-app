import { localEngine } from "@embedpdf/engine"
import { AnnotationToken } from "@embedpdf/plugin-annotation/contract/host"
import { HistoryToken } from "@embedpdf/react/history"
import { SelectionToken } from "@embedpdf/react/selection"
import { createKernel, type PageRef } from "@embedpdf/react/runtime"
import { InteractionToken } from "@embedpdf/plugin-interaction/contract/host"
import { expect, it, vi } from "vitest"
import { PDF_TOOLS } from "../components/widgets/pdf/pdf-toolbar"
import { PDF_VIEWER_PLUGINS } from "../components/widgets/pdf/pdf-widget"

function samplePdf() {
  const content = "BT /F1 16 Tf 20 270 Td (Selectable text) Tj ET"
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ]
  let pdf = "%PDF-1.4\n"
  const offsets = objects.map((object, index) => {
    const offset = pdf.length
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(pdf)
}

it("registers the board toolbar tools and writes PDF annotations that survive download", async () => {
  const engine = localEngine()
  const kernel = createKernel({ engine, plugins: PDF_VIEWER_PLUGINS })
  try {
    await kernel.start()
    const { document } = await kernel.documents.open({ kind: "bytes", bytes: samplePdf() })
    const interaction = kernel.capability(InteractionToken, document.id)
    const annotation = kernel.capability(AnnotationToken, document.id)
    const selection = kernel.capability(SelectionToken, document.id)
    const history = kernel.capability(HistoryToken, document.id)

    for (const { id } of PDF_TOOLS) {
      expect(interaction.hasTool(id), id).toBe(true)
      interaction.activateTool(id)
      expect(interaction.getActiveToolId()).toBe(id)
    }

    const page: PageRef = { kind: "objectNumber", objectNumber: 3 }
    const dispatch = (phase: "down" | "move" | "up", x: number, y: number) => {
      const point = { x, y }
      interaction.dispatchPointer({
        phase,
        viewport: point,
        page: { ref: page, point, scale: 1 },
        modifiers: { shift: false, alt: false, ctrl: false, meta: false },
      })
    }
    for (const [tool, x, y] of [
      ["square", 45, 120],
      ["circle", 150, 120],
      ["free-text", 235, 120],
      ["note", 350, 215],
    ] as const) {
      const before = annotation.list().length
      interaction.activateTool(tool)
      dispatch("down", x, y)
      dispatch("up", x, y)
      await vi.waitFor(() => expect(annotation.list()).toHaveLength(before + 1))
      await vi.waitFor(() =>
        expect(annotation.list().every(({ ref }) => !annotation.isPending(ref))).toBe(true),
      )
      if (tool === "free-text") {
        await vi.waitFor(() => expect(annotation.text.getEditing()?.subtype).toBe("free-text"))
        annotation.draftContents(annotation.text.getEditing()!.ref, "PDF text box")
        await annotation.text.end()
      }
    }
    await vi.waitFor(() =>
      expect(annotation.list().map(({ subtype }) => subtype)).toEqual(
        expect.arrayContaining(["square", "circle", "free-text", "text"]),
      ),
    )
    const note = annotation.list().find(({ subtype }) => subtype === "text")!
    await annotation.comments.setText(note.ref, "Review this page")

    interaction.activateTool("pointer")
    selection.selectPage(0)
    expect(await selection.readText()).toContain("Selectable text")
    await vi.waitFor(() => expect(selection.listRects(0)).toHaveLength(1))
    const { x, y, width, height } = selection.listRects(0)[0]
    selection.clear()
    const middleY = y + height / 2
    for (const tool of ["pointer", "highlight", "underline"] as const) {
      interaction.activateTool(tool)
      dispatch("down", x + 1, middleY)
      dispatch("move", x + width - 1, middleY)
      dispatch("up", x + width - 1, middleY)
      if (tool === "pointer") {
        expect(await selection.readText()).toContain("Selectable text")
        selection.clear()
        continue
      }
      await vi.waitFor(() =>
        expect(
          annotation
            .list()
            .some(({ subtype, ref }) => subtype === tool && !annotation.isPending(ref)),
        ).toBe(true),
      )
    }
    const historyCompleted = vi.fn()
    history.onUndone(historyCompleted)
    expect(history.canUndo()).toBe(true)
    history.undo()
    await vi.waitFor(() =>
      expect(historyCompleted).toHaveBeenCalledWith(
        expect.objectContaining({ redo: false, skipped: 0 }),
      ),
    )
    expect(annotation.list().some(({ subtype }) => subtype === "underline")).toBe(false)
    history.redo()
    await vi.waitFor(() =>
      expect(historyCompleted).toHaveBeenCalledWith(
        expect.objectContaining({ redo: true, skipped: 0 }),
      ),
    )
    expect(annotation.list().some(({ subtype }) => subtype === "underline")).toBe(true)

    const bytes = await kernel.documents.download(document.id)
    const { document: exported } = await kernel.documents.open({ kind: "bytes", bytes })
    const reopened = kernel.capability(AnnotationToken, exported.id)
    await vi.waitFor(() =>
      expect(reopened.list()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ subtype: "text", contents: "Review this page" }),
          expect.objectContaining({ subtype: "free-text", contents: "PDF text box" }),
          expect.objectContaining({ subtype: "highlight" }),
          expect.objectContaining({ subtype: "underline" }),
        ]),
      ),
    )
  } finally {
    await kernel.destroy()
    await engine.destroy()
  }
})
