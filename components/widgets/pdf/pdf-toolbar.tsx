"use client"

import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Highlighter,
  MousePointer2,
  Pencil,
  Redo2,
  Square,
  StickyNote,
  Type,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"

import { useAnnotation } from "@embedpdf/react/annotation"
import { useHistory, useHistoryState } from "@embedpdf/react/history"
import { useInteraction, useInteractionState } from "@embedpdf/react/interaction"
import { saveFile, useDocuments } from "@embedpdf/react/runtime"
import { useStage, useStageState } from "@embedpdf/react/stage"

export const PDF_TOOLS: { id: string; label: string; Icon: LucideIcon }[] = [
  { id: "pointer", label: "Select text or marks", Icon: MousePointer2 },
  { id: "highlight", label: "Highlight text", Icon: Highlighter },
  { id: "underline", label: "Underline text", Icon: Underline },
  { id: "ink", label: "Pen", Icon: Pencil },
  { id: "square", label: "Rectangle", Icon: Square },
  { id: "circle", label: "Ellipse", Icon: Circle },
  { id: "free-text", label: "Text box", Icon: Type },
  { id: "note", label: "Sticky note", Icon: StickyNote },
]

const buttonClass =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground " +
  "transition-colors hover:bg-accent hover:text-accent-foreground " +
  "disabled:opacity-40 disabled:pointer-events-none " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
  "aria-pressed:bg-primary aria-pressed:text-primary-foreground"

export function PdfToolbar({ fileName }: { fileName: string }) {
  const annotation = useAnnotation()
  const interaction = useInteraction()
  const { activeToolId } = useInteractionState()
  const stage = useStage()
  const { zoomLevel, currentPageIndex, pageCount } = useStageState(
    ({ zoomLevel, currentPageIndex, pageCount }) => ({
      zoomLevel,
      currentPageIndex,
      pageCount,
    }),
  )
  const documents = useDocuments()
  const history = useHistory()
  const { canUndo, canRedo } = useHistoryState((s) => ({ canUndo: s.canUndo, canRedo: s.canRedo }))

  function pickTool(id: string) {
    if (annotation.text.getEditing()) {
      void annotation.text.end().catch(() => toast.error("Couldn’t save the PDF text box."))
    }
    interaction.activateTool(id)
  }

  const download = async () => {
    try {
      const base = fileName.replace(/\.pdf$/i, "")
      saveFile(await documents.download(), `${base}-marked.pdf`)
    } catch {
      toast.error("Couldn’t download this PDF.")
    }
  }

  return (
    <div className="board-pdf-controls">
      <div className="board-pdf-navigation" role="group" aria-label="PDF navigation">
        <div className="board-pdf-pages">
          <button
            type="button"
            className={buttonClass}
            title="Previous page"
            aria-label="Previous page"
            disabled={currentPageIndex < 1}
            onClick={() => stage.goToPage(currentPageIndex - 1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <span className="board-pdf-page-number">
            {pageCount ? `Page ${currentPageIndex + 1} of ${pageCount}` : "No pages"}
          </span>
          <button
            type="button"
            className={buttonClass}
            title="Next page"
            aria-label="Next page"
            disabled={currentPageIndex + 1 >= pageCount}
            onClick={() => stage.goToPage(currentPageIndex + 1)}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="board-pdf-pages" role="group" aria-label="PDF zoom">
          <button
            type="button"
            title="Zoom out"
            aria-label="Zoom out"
            className={buttonClass}
            onClick={() => stage.zoomOut()}
          >
            <ZoomOut className="size-4" aria-hidden="true" />
          </button>
          <span className="w-10 shrink-0 text-center text-xs tabular-nums text-muted-foreground">
            {Math.round(zoomLevel * 100)}%
          </span>
          <button
            type="button"
            title="Zoom in"
            aria-label="Zoom in"
            className={buttonClass}
            onClick={() => stage.zoomIn()}
          >
            <ZoomIn className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Fit width"
            aria-label="Fit width"
            className={buttonClass}
            onClick={() => stage.fitWidth()}
          >
            <ArrowLeftRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        role="toolbar"
        aria-label="PDF annotation tools"
        className="flex shrink-0 items-center gap-0.5 overflow-x-auto px-2 py-1"
      >
        {PDF_TOOLS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={activeToolId === id}
            disabled={!interaction.hasTool(id)}
            className={buttonClass}
            onClick={() => pickTool(id)}
          >
            <Icon className="size-4" />
          </button>
        ))}

        <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden />

        {/* Undo / Redo */}
        <button
          type="button"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className={buttonClass}
          disabled={!canUndo}
          onClick={() => void history.undo()}
        >
          <Undo2 className="size-4" />
        </button>
        <button
          type="button"
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          className={buttonClass}
          disabled={!canRedo}
          onClick={() => void history.redo()}
        >
          <Redo2 className="size-4" />
        </button>

        <span className="ml-auto" />
        <button
          type="button"
          title="Download PDF with your marks"
          aria-label="Download PDF with your marks"
          className={buttonClass}
          onClick={download}
        >
          <Download className="size-4" />
        </button>
      </div>
    </div>
  )
}
