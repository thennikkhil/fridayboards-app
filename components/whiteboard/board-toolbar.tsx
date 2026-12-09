"use client"

import { useState } from "react"
import {
  CircleDashed,
  Cylinder,
  Ellipse,
  Eraser,
  FileText,
  ImagePlus,
  MousePointer2,
  NotebookPen,
  PanelLeft,
  Pencil,
  PenLine,
  PenTool,
  Play,
  RectangleHorizontal,
  Shapes,
  StickyNote,
  Timer,
  Triangle,
  Type,
  Video,
} from "lucide-react"
import type { IconName } from "../ui-kit"
import { SHAPE_COLORS, type BoardShape, type ShapeColor } from "@/lib/board-shapes"
import { DRAWING_COLORS, MAX_STROKE_WIDTH, type DrawingStyle } from "@/lib/board-drawing"
import type { EraserMode } from "@/lib/board-eraser"

const drawTools = [
  { id: "cursor", label: "Select", key: "V", icon: MousePointer2 },
  { id: "pen", label: "Draw", key: "P", icon: PenLine },
  { id: "shapes", label: "Shapes", key: "R", icon: Shapes },
  { id: "eraser", label: "Eraser", key: "E", icon: Eraser },
] as const

const shapes = [
  { id: "rect", label: "Rectangle", icon: RectangleHorizontal },
  { id: "triangle", label: "Triangle", icon: Triangle },
  { id: "ellipse", label: "Ellipse", icon: Ellipse },
  { id: "cylinder", label: "Cylinder", icon: Cylinder },
] as const
const erasers = [
  { id: "object", label: "Whole object", icon: Eraser },
  { id: "precision", label: "Precision", icon: CircleDashed },
] as const

export function BoardToolbar({
  tool,
  drawing,
  shape,
  shapeColor,
  eraserMode,
  onPick,
  onDrawing,
  onShape,
  onShapeColor,
  onEraserMode,
  onImage,
  onPdf,
  onWidget,
}: {
  tool: IconName
  drawing: DrawingStyle
  shape: BoardShape
  shapeColor: ShapeColor | null
  eraserMode: EraserMode
  onPick: (tool: IconName) => void
  onDrawing: (style: DrawingStyle) => void
  onShape: (shape: BoardShape) => void
  onShapeColor: (color: ShapeColor) => void
  onEraserMode: (mode: EraserMode) => void
  onImage: () => void
  onPdf: () => void
  onWidget: (type: string) => void
}) {
  const [compact, setCompact] = useState<boolean | null>(null)

  return (
    <aside
      className="board-toolbar"
      aria-label="Board tools"
      data-layout={compact === null ? "auto" : compact ? "compact" : "expanded"}
    >
      <header className="board-toolbar-header">
        <span className="board-tool-label">Board tools</span>
        <button
          type="button"
          aria-label="Toggle toolbar labels"
          title="Toggle toolbar labels"
          onClick={() =>
            setCompact((previous) => !(previous ?? window.matchMedia("(max-width: 760px)").matches))
          }
        >
          <PanelLeft size={16} aria-hidden="true" />
        </button>
      </header>
      <div className="board-toolbar-scroll">
        <div className="board-tool-group" data-tone="draw" role="group" aria-label="Draw and edit">
          <h2>Draw &amp; edit</h2>
          {drawTools.map(({ id, label, key, icon }) => {
            const ToolIcon =
              id === "pen" && drawing.tool === "pencil"
                ? Pencil
                : id === "eraser" && eraserMode === "precision"
                  ? CircleDashed
                  : icon
            return (
              <div key={id}>
                <button
                  className="board-tool"
                  type="button"
                  title={`${label} (${key})`}
                  aria-label={label}
                  aria-pressed={tool === id}
                  onClick={() => onPick(id)}
                >
                  <ToolIcon size={17} aria-hidden="true" />
                  <span className="board-tool-label">{label}</span>
                  <kbd aria-hidden="true">{key}</kbd>
                </button>
                {id === "pen" && tool === "pen" && (
                  <div className="board-drawing-options" role="group" aria-label="Drawing options">
                    <div className="board-brush-picker" role="group" aria-label="Drawing tool">
                      <button
                        type="button"
                        title="Pen"
                        aria-label="Pen"
                        aria-pressed={drawing.tool === "pen"}
                        onClick={() => onDrawing({ ...drawing, tool: "pen" })}
                      >
                        <PenTool size={14} aria-hidden="true" />
                        <span className="board-tool-label">Pen</span>
                      </button>
                      <button
                        type="button"
                        title="Pencil"
                        aria-label="Pencil"
                        aria-pressed={drawing.tool === "pencil"}
                        onClick={() => onDrawing({ ...drawing, tool: "pencil" })}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        <span className="board-tool-label">Pencil</span>
                      </button>
                    </div>
                    <div className="board-shape-colors" role="group" aria-label="Drawing colors">
                      {DRAWING_COLORS.map(({ label, value }) => (
                        <button
                          key={value}
                          type="button"
                          title={label}
                          aria-label={label}
                          aria-pressed={value === drawing.color}
                          onClick={() => onDrawing({ ...drawing, color: value })}
                        >
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: value, borderColor: value }}
                          />
                        </button>
                      ))}
                    </div>
                    <label className="board-drawing-color">
                      <span className="board-tool-label">Custom color</span>
                      <input
                        type="color"
                        aria-label="Custom drawing color"
                        value={drawing.color}
                        onChange={(event) =>
                          onDrawing({ ...drawing, color: event.currentTarget.value })
                        }
                      />
                    </label>
                    <label className="board-drawing-width">
                      <span className="board-tool-label">Width</span>
                      <output aria-hidden="true">{drawing.width}px</output>
                      <input
                        type="range"
                        min={1}
                        max={MAX_STROKE_WIDTH}
                        value={drawing.width}
                        aria-label="Stroke width"
                        aria-valuetext={`${drawing.width} pixels`}
                        onChange={(event) =>
                          onDrawing({ ...drawing, width: event.currentTarget.valueAsNumber })
                        }
                      />
                    </label>
                  </div>
                )}
                {id === "shapes" && tool === "shapes" && (
                  <div className="board-shape-picker" role="group" aria-label="Shape type">
                    {shapes.map(({ id, label, icon: ShapeIcon }) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={id === shape}
                        title={label}
                        aria-label={label}
                        onClick={() => onShape(id)}
                      >
                        <ShapeIcon size={16} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
                {id === "eraser" && tool === "eraser" && (
                  <div
                    className="board-drawing-options board-brush-picker board-eraser-options"
                    role="group"
                    aria-label="Eraser mode"
                  >
                    {erasers.map(({ id, label, icon: EraserIcon }) => (
                      <button
                        key={id}
                        type="button"
                        title={label}
                        aria-label={label}
                        aria-pressed={eraserMode === id}
                        onClick={() => onEraserMode(id)}
                      >
                        <EraserIcon size={14} aria-hidden="true" />
                        <span className="board-tool-label">{label}</span>
                      </button>
                    ))}
                  </div>
                )}
                {id === "shapes" && shapeColor && (
                  <div className="board-shape-colors" role="group" aria-label="Shape color">
                    {(
                      Object.entries(SHAPE_COLORS) as [
                        ShapeColor,
                        (typeof SHAPE_COLORS)[ShapeColor],
                      ][]
                    ).map(([color, swatch]) => (
                      <button
                        key={color}
                        type="button"
                        aria-pressed={color === shapeColor}
                        title={swatch.label}
                        aria-label={swatch.label}
                        onClick={() => onShapeColor(color)}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            backgroundColor: swatch.fill === "none" ? "transparent" : swatch.fill,
                            borderColor: swatch.stroke,
                          }}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <div className="board-tool-group" data-tone="content" role="group" aria-label="Add content">
          <h2>Add content</h2>
          <button
            type="button"
            className="board-tool"
            title="Text (T)"
            aria-label="Text"
            aria-pressed={tool === "text"}
            onClick={() => onPick("text")}
          >
            <Type size={17} aria-hidden="true" /> <span className="board-tool-label">Text</span>{" "}
            <kbd aria-hidden="true">T</kbd>
          </button>
          <button
            type="button"
            className="board-tool"
            title="Sticky note (N)"
            aria-label="Sticky note"
            aria-pressed={tool === "link"}
            onClick={() => onPick("link")}
          >
            <StickyNote size={17} aria-hidden="true" />{" "}
            <span className="board-tool-label">Sticky note</span> <kbd aria-hidden="true">N</kbd>
          </button>
          <button
            type="button"
            className="board-tool"
            title="Upload image"
            aria-label="Upload image"
            onClick={onImage}
          >
            <ImagePlus size={17} aria-hidden="true" />{" "}
            <span className="board-tool-label">Image</span>
          </button>
          <button
            type="button"
            className="board-tool"
            title="Add PDF"
            aria-label="Add PDF"
            onClick={onPdf}
          >
            <FileText size={17} aria-hidden="true" /> <span className="board-tool-label">PDF</span>
          </button>
          {[
            { type: "notes", label: "Notes", icon: NotebookPen },
            { type: "youtube", label: "YouTube", icon: Play },
            { type: "timer", label: "Timer", icon: Timer },
          ].map(({ type, label, icon: ToolIcon }) => (
            <button
              key={type}
              type="button"
              className="board-tool"
              title={`Add ${label}`}
              aria-label={`Add ${label}`}
              onClick={() => onWidget(type)}
            >
              <ToolIcon size={17} aria-hidden="true" />{" "}
              <span className="board-tool-label">{label}</span>
            </button>
          ))}
        </div>

        <div
          className="board-tool-group"
          data-tone="session"
          role="group"
          aria-label="Session tools"
        >
          <h2>Session</h2>
          <button
            type="button"
            className="board-tool"
            title="Add video call"
            aria-label="Add video call"
            onClick={() => onWidget("call")}
          >
            <Video size={17} aria-hidden="true" />{" "}
            <span className="board-tool-label">Video call</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
