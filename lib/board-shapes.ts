export const SHAPE_COLORS = {
  lavender: { label: "Lavender", fill: "#e7ddf8", stroke: "#765ba3" },
  blue: { label: "Sky blue", fill: "#dceafa", stroke: "#4775a5" },
  green: { label: "Sage green", fill: "#dceee5", stroke: "#4b7965" },
  yellow: { label: "Honey yellow", fill: "#f8ecc0", stroke: "#9c742e" },
  coral: { label: "Soft coral", fill: "#f8ddd5", stroke: "#a75247" },
  outline: { label: "Outline only", fill: "none", stroke: "#514b43" },
} as const

export type ShapeColor = keyof typeof SHAPE_COLORS
export type BoardShape = "rect" | "triangle" | "ellipse" | "cylinder"

export function isBoardShape(kind: string): kind is BoardShape {
  return kind === "rect" || kind === "triangle" || kind === "ellipse" || kind === "cylinder"
}
