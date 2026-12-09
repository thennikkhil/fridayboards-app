import { afterEach, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "../app/api/youtube/search/route"

const { findOne, updateOne } = vi.hoisted(() => ({ findOne: vi.fn(), updateOne: vi.fn() }))
vi.mock("@/lib/models", () => ({ YtCache: { findOne, updateOne } }))
vi.mock("@/lib/db", () => ({ connectDb: vi.fn() }))
vi.mock("@/lib/session", () => ({ getUser: async () => ({ id: "youtube-test-user" }) }))

afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it("refreshes an older cache entry with a request for 20 videos", async () => {
  const oldCache = { results: Array.from({ length: 8 }, () => ({ id: "older" })), resultLimit: 8 }
  findOne.mockImplementation(({ resultLimit }) => ({
    lean: async () => (resultLimit === oldCache.resultLimit ? oldCache : null),
  }))
  vi.stubEnv("YOUTUBE_API_KEY", "test-key")
  const items = Array.from({ length: 20 }, (_, index) => ({
    id: { videoId: String(index) },
    snippet: { title: `Video ${index}`, channelTitle: "Channel" },
  }))
  const fetchVideo = vi.fn(async (url: URL, options: RequestInit) => {
    expect(url.searchParams.get("maxResults")).toBe("20")
    expect(url.searchParams.has("key")).toBe(false)
    expect(new Headers(options.headers).get("x-goog-api-key")).toBe("test-key")
    return Response.json({ items })
  })
  vi.stubGlobal("fetch", fetchVideo)

  const response = await GET(new NextRequest("http://localhost/api/youtube/search?q=design"))

  expect(response.status).toBe(200)
  expect((await response.json()).results).toHaveLength(20)
  expect(fetchVideo).toHaveBeenCalledOnce()
  expect(updateOne).toHaveBeenCalledWith(
    { query: "design" },
    expect.objectContaining({ resultLimit: 20 }),
    { upsert: true },
  )
})

it("reuses a current cache entry even when YouTube returned fewer matches", async () => {
  const results = [{ id: "only-match", title: "Only match" }]
  findOne.mockReturnValue({ lean: async () => ({ results }) })
  const fetchVideo = vi.fn()
  vi.stubGlobal("fetch", fetchVideo)

  const response = await GET(new NextRequest("http://localhost/api/youtube/search?q=specific"))

  expect(await response.json()).toEqual({ results })
  expect(findOne).toHaveBeenCalledWith(
    expect.objectContaining({ query: "specific", resultLimit: 20 }),
  )
  expect(fetchVideo).not.toHaveBeenCalled()
})

it("returns a gateway error without caching a malformed YouTube result", async () => {
  findOne.mockReturnValue({ lean: async () => null })
  vi.stubEnv("YOUTUBE_API_KEY", "test-key")
  vi.stubGlobal("fetch", async () => Response.json({ items: [{ id: {}, snippet: {} }] }))

  const response = await GET(new NextRequest("http://localhost/api/youtube/search?q=biology"))

  expect(response.status).toBe(502)
  expect(updateOne).not.toHaveBeenCalled()
})
