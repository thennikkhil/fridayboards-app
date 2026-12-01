import { expect, it } from "vitest"
import { parseYouTubeLink } from "../components/widgets/youtube"

const id = "kAyyb8_-xdQ"

it.each([
  `https://www.youtube.com/watch?v=${id}&t=42`,
  `youtu.be/${id}?si=share`,
  `https://m.youtube.com/shorts/${id}`,
  `https://www.youtube.com/live/${id}`,
  `www.youtube-nocookie.com/embed/${id}`,
])("opens the same video from %s", (url) => {
  expect(parseYouTubeLink(url)).toBe(id)
})

it.each([
  "youtube productivity tips",
  "https://www.youtube.com/playlist?list=example",
  "https://youtu.be/too-short",
  `https://youtube.com.example.com/watch?v=${id}`,
])("does not turn %s into an embedded video", (input) => {
  expect(parseYouTubeLink(input)).toBeNull()
})
