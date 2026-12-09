import { ImageResponse } from "next/og"
import { brandName } from "@/lib/brand"

export const alt = "fridayboards, a shared whiteboard for study groups"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        padding: 76,
        backgroundColor: "#f6f2e9",
        color: "#24231f",
      }}
    >
      <div style={{ fontSize: 44, fontWeight: 700 }}>{brandName}</div>
      <div style={{ display: "flex", gap: 12, marginTop: 36 }}>
        <span style={{ width: 72, height: 12, backgroundColor: "#f36f53" }} />
        <span style={{ width: 72, height: 12, backgroundColor: "#cfc8f4" }} />
        <span style={{ width: 72, height: 12, backgroundColor: "#b9ddc5" }} />
      </div>
      <div style={{ maxWidth: 940, fontSize: 92, fontWeight: 700, marginTop: 30 }}>
        A whiteboard for study groups
      </div>
      <div style={{ fontSize: 34, marginTop: 20 }}>A personal development project</div>
    </div>,
    size,
  )
}
