export const spaceIcons = [
  "dot",
  "board",
  "star",
  "book",
  "palette",
  "rocket",
  "music",
  "coffee",
] as const
export type SpaceIcon = (typeof spaceIcons)[number]
