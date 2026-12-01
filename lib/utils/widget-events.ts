// Keep canvas shortcuts from firing inside widgets.
export const CANVAS_IGNORE_ATTR = "data-canvas-ignore"

export function isFromWidgetBody(event: Event): boolean {
  const target = event.target
  return target instanceof Element && target.closest(`[${CANVAS_IGNORE_ATTR}]`) !== null
}
