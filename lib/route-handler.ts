import { unstable_rethrow } from "next/navigation"

export function routeHandler<Args extends unknown[]>(
  tag: string,
  fallback: string,
  handle: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    try {
      const response = await handle(...args)
      if (response.status >= 500) console.error(`[${tag}] HTTP ${response.status}`)
      else if (response.status >= 400) console.warn(`[${tag}] HTTP ${response.status}`)
      if (response.status >= 400 && !response.headers.get("content-type")?.includes("json")) {
        const headers = new Headers(response.headers)
        headers.delete("content-type")
        headers.delete("content-length")
        headers.delete("content-encoding")
        return Response.json({ error: fallback }, { status: response.status, headers })
      }
      return response
    } catch (error: unknown) {
      unstable_rethrow(error)
      console.error(`[${tag}] ${fallback}`, error instanceof Error ? error.name : "Unknown error")
      return Response.json(
        { error: fallback },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      )
    }
  }
}
