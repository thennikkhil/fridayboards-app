import { expect, it, vi } from "vitest"
import { routeHandler } from "@/lib/route-handler"

it("logs a tagged failure and returns a public JSON error", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  try {
    const route = routeHandler("files", "Couldn’t load the file.", async () => {
      throw new Error("private backend detail")
    })
    const response = await route()
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: "Couldn’t load the file." })
    expect(log.mock.calls[0][0]).toMatch(/^\[files\]/)
  } finally {
    log.mockRestore()
  }
})

it("keeps retry headers when a provider returns a plain-text error", async () => {
  const route = routeHandler(
    "auth",
    "Sign-in unavailable.",
    async () => new Response("Unavailable", { status: 429, headers: { "Retry-After": "30" } }),
  )
  const response = await route()
  expect(response.status).toBe(429)
  expect(response.headers.get("Retry-After")).toBe("30")
  expect(await response.json()).toEqual({ error: "Sign-in unavailable." })
})
