import { routeHandler } from "@/lib/route-handler"
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getUser } from "@/lib/session"
import { connectDb } from "@/lib/db"
import { YtCache } from "@/lib/models"

const searchResponse = z.object({
  items: z
    .array(
      z.object({
        id: z.object({ videoId: z.string() }),
        snippet: z.object({
          title: z.string(),
          channelTitle: z.string(),
          thumbnails: z.object({ medium: z.object({ url: z.string() }).optional() }).optional(),
        }),
      }),
    )
    .default([]),
})

const RESULT_LIMIT = 20
const hits = new Map<string, number[]>()
function limited(uid: string) {
  const now = Date.now()
  const arr = (hits.get(uid) ?? []).filter((t) => now - t < 60_000)
  arr.push(now)
  hits.set(uid, arr)
  return arr.length > 8
}
const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")

export const GET = routeHandler(
  "youtube/search",
  "YouTube search failed.",
  async (req: NextRequest) => {
    const user = await getUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const parsed = z.string().trim().min(1).max(100).safeParse(req.nextUrl.searchParams.get("q"))
    if (!parsed.success)
      return NextResponse.json({ error: "Type something to search" }, { status: 400 })
    const query = parsed.data.toLowerCase()

    await connectDb()
    const cached = await YtCache.findOne({
      query,
      resultLimit: RESULT_LIMIT,
      expiresAt: { $gt: new Date() },
    }).lean()
    if (cached) return NextResponse.json({ results: cached.results })

    if (limited(user.id))
      return NextResponse.json({ error: "Slow down — try again in a minute" }, { status: 429 })
    const key = process.env.YOUTUBE_API_KEY
    if (!key)
      return NextResponse.json({ error: "YouTube search isn't configured" }, { status: 500 })

    const url = new URL("https://www.googleapis.com/youtube/v3/search")
    url.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      videoEmbeddable: "true",
      maxResults: String(RESULT_LIMIT),
      q: query,
    }).toString()
    const r = await fetch(url, { headers: { "x-goog-api-key": key } })
    if (!r.ok)
      return NextResponse.json(
        {
          error:
            r.status === 403
              ? "Search quota reached for today — paste a YouTube link instead."
              : "YouTube search failed",
        },
        { status: r.status === 403 ? 429 : 502 },
      )
    const payload = searchResponse.safeParse(await r.json().catch(() => null))
    if (!payload.success)
      return NextResponse.json({ error: "Invalid YouTube response" }, { status: 502 })
    const results = payload.data.items.map((i) => ({
      id: i.id.videoId,
      title: decode(i.snippet.title),
      channel: decode(i.snippet.channelTitle),
      thumb: i.snippet.thumbnails?.medium?.url ?? "",
    }))
    await YtCache.updateOne(
      { query },
      {
        query,
        results,
        resultLimit: RESULT_LIMIT,
        expiresAt: new Date(Date.now() + 24 * 3600_000),
      },
      { upsert: true },
    )
    return NextResponse.json({ results })
  },
)
