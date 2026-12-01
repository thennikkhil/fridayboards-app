"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type React from "react"
import { toast } from "sonner"
import { Trash2 } from "lucide-react"

import {
  AnnotationLayer,
  AnnotationMenu,
  annotationKey,
  annotationPlugin,
  useAnnotation,
  useAnnotationEvent,
  useAnnotationState,
  type Annotation,
} from "@embedpdf/react/annotation"
import {
  commandsPlugin,
  standardCommands,
  useCommandShortcuts,
  useCommandsEvent,
} from "@embedpdf/react/commands"
import { historyPlugin } from "@embedpdf/react/history"
import { interactionPlugin } from "@embedpdf/react/interaction"
import { RenderLayer, renderPlugin } from "@embedpdf/react/render"
import { DocumentGate, Viewer } from "@embedpdf/react/runtime"
import {
  SelectionClipboard,
  SelectionHandles,
  SelectionLayer,
  SelectionMenu,
  copySelection,
  selectionPlugin,
  useSelection,
} from "@embedpdf/react/selection"
import { Stage, stagePlugin } from "@embedpdf/react/stage"

import { CANVAS_IGNORE_ATTR } from "@/lib/utils/widget-events"

import { PdfToolbar } from "./pdf-toolbar"
import { pdfEngine } from "./pdf-engine"
import { readFreshPdf } from "./upload-pdf"

type Props = { fileId: string; fileName: string; canvasScale: number }

export const PDF_VIEWER_PLUGINS = [
  stagePlugin(),
  renderPlugin(),
  interactionPlugin(),
  selectionPlugin(),
  annotationPlugin({
    // Markup drags should select text even over an existing annotation.
    tools: [
      { id: "highlight", enables: ["text-select"], cursor: "text" },
      { id: "underline", enables: ["text-select"], cursor: "text" },
    ],
  }),
  historyPlugin(),
  commandsPlugin({ commands: [...standardCommands] }),
]

async function fetchPdf(fileId: string, signal: AbortSignal) {
  try {
    const fresh = await readFreshPdf(fileId, signal)
    if (fresh) return { kind: "bytes" as const, bytes: new Uint8Array(fresh) }

    const link = await fetch(`/api/files/${encodeURIComponent(fileId)}/url`, { signal })
    if (link.status === 401) throw new Error("Sign in to open this PDF.")
    if (link.status === 403) throw new Error("You don’t have access to this PDF.")
    if (link.status === 404) throw new Error("This PDF is no longer available.")
    if (!link.ok) throw new Error("Couldn’t get the PDF link.")
    const { url } = (await link.json()) as { url: string }
    const response = await fetch(url, { signal })
    if (!response.ok) throw new Error("Couldn’t download the PDF from storage.")
    return { kind: "bytes" as const, bytes: new Uint8Array(await response.arrayBuffer()) }
  } catch (error: unknown) {
    if (!signal.aborted && error instanceof TypeError) {
      throw new Error("Couldn’t reach file storage. Check your connection and try again.")
    }
    throw error
  }
}

function SelectionActions() {
  const selection = useSelection()
  return (
    <div className="flex gap-1 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md">
      {selection.canCopy() && (
        <button
          type="button"
          className="rounded-md px-2.5 py-1 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() =>
            void copySelection(selection)
              .then(() => selection.clear())
              .catch(() => toast.error("Your browser blocked copying."))
          }
        >
          Copy
        </button>
      )}
      <button
        type="button"
        className="rounded-md px-2.5 py-1 text-sm text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => selection.clear()}
      >
        Clear
      </button>
    </div>
  )
}

/**
 * Clears the text selection after the "copy" command runs (e.g. Ctrl+C),
 * so copied text goes back to normal immediately.
 */
function CopyThenClear() {
  const selection = useSelection()
  useCommandsEvent(
    (commands) => commands.onExecuted,
    (event) => {
      if (event.commandId === "copy") {
        selection.clear()
      }
    },
  )
  return null
}

/** Floating menu that appears when one or more annotations are selected. */
function AnnotationActions() {
  const annotation = useAnnotation()
  const { selected, editing } = useAnnotationState((state) => ({
    selected: state.selected,
    editing: state.editing,
  }))

  if (!selected.length || editing) return null

  const note = selected.length === 1 && selected[0].subtype === "text" ? selected[0] : null
  return (
    <div className="board-pdf-annotation-menu">
      {note && <PdfNoteEditor key={annotationKey(note.ref)} note={note} />}
      <button
        type="button"
        title="Delete selected annotation (Delete)"
        aria-label="Delete selected annotation"
        disabled={
          !selected.every(({ ref }) => annotation.canDelete(ref) && annotation.isEditable(ref))
        }
        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() =>
          void annotation.selection
            .delete()
            .catch(() => toast.error("Couldn't delete the annotation."))
        }
      >
        <Trash2 className="size-3.5" />
        Delete
      </button>
    </div>
  )
}

function PdfNoteEditor({ note }: { note: Annotation }) {
  const { comments } = useAnnotation()
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const contents = note.contents ?? ""
  const canEdit = comments.canSetText(note.ref)

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        if (draft === null || saving || !canEdit) return
        setSaving(true)
        try {
          await comments.setText(note.ref, draft)
          setDraft(null)
        } catch {
          toast.error("Couldn’t save this PDF note.")
        } finally {
          setSaving(false)
        }
      }}
    >
      <label>
        Sticky note
        <textarea
          autoFocus={canEdit}
          value={draft ?? contents}
          onChange={(event) => setDraft(event.currentTarget.value)}
          readOnly={!canEdit || saving}
          placeholder="Write a note…"
          rows={3}
        />
      </label>
      {canEdit && (
        <button
          className="thumbnail-secondary"
          disabled={draft === null || draft === contents || saving}
          type="submit"
        >
          {saving ? "Saving…" : "Save note"}
        </button>
      )}
    </form>
  )
}

function AnnotationErrors() {
  useAnnotationEvent(
    (annotation) => annotation.onWriteFailed,
    () => toast.error("Couldn’t apply the PDF annotation.", { id: "pdf-annotation-write" }),
  )
  return null
}

/** Wires standard keyboard shortcuts (Ctrl+C for copy, Delete to erase, Ctrl+Z for undo, etc.) */
function PdfShortcuts({ target }: { target: React.RefObject<HTMLElement | null> }) {
  useCommandShortcuts({ target })
  return null
}

function Loading() {
  return (
    <div className="flex h-full flex-col gap-3 p-4" role="status">
      <p className="text-sm text-muted-foreground">Opening PDF…</p>
      <div className="min-h-0 flex-1 animate-pulse rounded-md bg-muted" />
    </div>
  )
}

export function PdfWidget({ fileId, fileName, canvasScale }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [attempt, setAttempt] = useState(0)
  const initialDocuments = useMemo(
    () => [
      {
        name: fileName,
        source: (signal: AbortSignal) => fetchPdf(fileId, signal),
      },
    ],
    [fileId, fileName],
  )
  const loading = <Loading />

  function failure(message: string, retry = true) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
        <p role="alert">{message}</p>
        {retry && (
          <button
            type="button"
            className="thumbnail-secondary"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Try again
          </button>
        )}
      </div>
    )
  }

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const stop = (e: WheelEvent) => e.stopPropagation()
    el.addEventListener("wheel", stop, { passive: true })
    return () => el.removeEventListener("wheel", stop)
  }, [])

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      {...{ [CANVAS_IGNORE_ATTR]: "" }}
      onPointerDown={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest(
            "button, input, textarea, select, a[href], [contenteditable]:not([contenteditable=false])",
          )
        )
          return
        event.currentTarget.focus({ preventScroll: true })
      }}
      className="board-pdf-view flex flex-col overflow-hidden bg-muted/40 outline-none"
      // EmbedPDF uses viewport coordinates for input and untransformed dimensions for layout.
      style={{
        width: `${canvasScale * 100}%`,
        height: `${canvasScale * 100}%`,
        transform: `scale(${1 / canvasScale})`,
      }}
    >
      <Viewer
        key={`${fileId}:${attempt}`}
        engine={pdfEngine}
        plugins={PDF_VIEWER_PLUGINS}
        initialDocuments={initialDocuments}
        fallback={loading}
        renderError={() => failure("Couldn’t start the PDF viewer.")}
      >
        <DocumentGate
          fallback={loading}
          error={({ error }) => failure(error.message)}
          locked={() =>
            failure(
              "This PDF is password-protected. Upload an unlocked copy to open it here.",
              false,
            )
          }
        >
          <PdfToolbar fileName={fileName} />
          <SelectionClipboard target={rootRef} />
          <PdfShortcuts target={rootRef} />
          <CopyThenClear />
          <AnnotationErrors />
          <Stage
            className="min-h-0 flex-1"
            overlay={
              <>
                <SelectionMenu placement="top" gap={8}>
                  <SelectionActions />
                </SelectionMenu>
                <SelectionHandles />
                <AnnotationMenu placement="top" gap={8}>
                  <AnnotationActions />
                </AnnotationMenu>
              </>
            }
          >
            {() => (
              <>
                <RenderLayer />
                <SelectionLayer />
                <AnnotationLayer />
              </>
            )}
          </Stage>
        </DocumentGate>
      </Viewer>
    </div>
  )
}
