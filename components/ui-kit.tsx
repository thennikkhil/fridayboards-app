"use client"
import Image from "next/image"
import { brandName } from "@/lib/brand"
import {
  ArrowRight,
  PanelsTopLeft,
  Check,
  ChevronDown,
  Circle,
  MousePointer2,
  Eraser,
  FileText,
  Grid2X2,
  House,
  Image as ImageIcon,
  Layers,
  Link2,
  Menu,
  MessageSquare,
  Music,
  Pencil,
  Play,
  Plus,
  Search,
  Share2,
  Shapes,
  Star,
  Type,
  Timer,
  Undo2,
  Video,
  ZoomIn,
} from "lucide-react"
import { useState } from "react"
import { usePathname, useRouter } from "next/navigation"

export type Page = "landing" | "auth" | "dashboard" | "create" | "board"
const icons = {
  arrow: ArrowRight,
  board: PanelsTopLeft,
  check: Check,
  chevron: ChevronDown,
  circle: Circle,
  cursor: MousePointer2,
  eraser: Eraser,
  file: FileText,
  grid: Grid2X2,
  home: House,
  image: ImageIcon,
  layers: Layers,
  link: Link2,
  menu: Menu,
  message: MessageSquare,
  music: Music,
  pen: Pencil,
  play: Play,
  plus: Plus,
  search: Search,
  share: Share2,
  shapes: Shapes,
  star: Star,
  text: Type,
  timer: Timer,
  undo: Undo2,
  video: Video,
  zoom: ZoomIn,
}
export type IconName = keyof typeof icons

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const Glyph = icons[name]
  return <Glyph size={size} strokeWidth={1.8} aria-hidden="true" />
}

export function BrandMark({ size = 29 }: { size?: number }) {
  return <Image src="/icon.png" alt="" width={size} height={size} unoptimized />
}

export function Logo({ light = false }: { light?: boolean }) {
  const router = useRouter()
  const pathname = usePathname()
  const [openingHome, setOpeningHome] = useState(false)
  return (
    <button
      type="button"
      className={`logo ${light ? "text-cream" : ""}`}
      onClick={() => {
        if (openingHome || pathname === "/") return
        setOpeningHome(true)
        router.push("/")
      }}
      disabled={openingHome}
      aria-label={`${brandName} home`}
      aria-busy={openingHome}
    >
      {openingHome ? <span className="logo-spinner" aria-hidden="true" /> : <BrandMark />}
      <span>{brandName}</span>
    </button>
  )
}
