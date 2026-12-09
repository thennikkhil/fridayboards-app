export const RESIZE_HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const
export type ResizeHandle = (typeof RESIZE_HANDLES)[number]
export type ResizeBounds = { x: number; y: number; w: number; h: number }
export const DEFAULT_WIDGET_HEADER_HEIGHT = 40

export function widgetHeaderHeight(
  { w, h }: Pick<ResizeBounds, "w" | "h">,
  defaultSize: { w: number; h: number },
  zoom: number,
) {
  const growth = Math.max(w / defaultSize.w, h / defaultSize.h)
  const sizeScale = Math.min(1.65, Math.max(0.85, 1 + (growth - 1) * 0.7))
  // Keep controls usable when zoomed out while reserving room for the title and body.
  return Math.round(
    DEFAULT_WIDGET_HEADER_HEIGHT *
      Math.min(Math.max(sizeScale, 0.85 / zoom), w / 245, h / (2 * DEFAULT_WIDGET_HEADER_HEIGHT)),
  )
}

export function sameBounds(a: ResizeBounds, b: ResizeBounds) {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
}

export function resizeBounds(
  start: ResizeBounds,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  {
    minSize,
    aspectRatio,
    minHeightForWidth,
  }: {
    minSize: { w: number; h: number }
    aspectRatio?: number
    minHeightForWidth?: (width: number) => number
  },
): ResizeBounds {
  const horizontal = handle.includes("w") ? -1 : handle.includes("e") ? 1 : 0
  const vertical = handle.includes("n") ? -1 : handle.includes("s") ? 1 : 0
  const requestedWidth = start.w + dx * horizontal
  const requestedHeight = start.h + dy * vertical

  let w = horizontal ? Math.max(minSize.w, requestedWidth) : start.w
  let h = vertical ? Math.max(minSize.h, requestedHeight) : start.h
  if (aspectRatio) {
    // Project corner drags onto the aspect ratio. Edge drags follow their own axis.
    const slope = 1 / aspectRatio
    const width =
      horizontal && vertical
        ? (requestedWidth + requestedHeight * slope) / (1 + slope * slope)
        : horizontal
          ? requestedWidth
          : requestedHeight * aspectRatio
    w = Math.max(minSize.w, minSize.h * aspectRatio, width)
    h = w / aspectRatio
  } else if (minHeightForWidth) {
    h = Math.max(h, minHeightForWidth(w))
  }

  return {
    x:
      start.x + (horizontal < 0 ? start.w - w : !horizontal && aspectRatio ? (start.w - w) / 2 : 0),
    y: start.y + (vertical < 0 ? start.h - h : !vertical && aspectRatio ? (start.h - h) / 2 : 0),
    w,
    h,
  }
}
