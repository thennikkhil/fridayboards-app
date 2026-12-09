import Image from "next/image"
import { ArrowRight, Film, Hourglass, Star } from "lucide-react"
import type { BoardCard } from "../dashboard"
export function BoardPreviewCard({
  board,
  opening,
  onOpen,
}: {
  board: BoardCard
  opening: boolean
  onOpen: () => void
}) {
  return (
    <button
      className={`board-card${opening ? " opening" : ""}`}
      onClick={onOpen}
      disabled={opening}
    >
      <div className={`board-thumb ${board.kind}`}>
        {board.kind === "bio" && (
          <>
            <span className="cell c1" />
            <span className="cell c2" />
            <b>
              CELL
              <br />
              DIVISION
            </b>
            <i>
              mitosis <ArrowRight size="1em" aria-hidden="true" />
            </i>
          </>
        )}
        {board.kind === "brand" && (
          <>
            <span className="swatch s1" />
            <span className="swatch s2" />
            <span className="swatch s3" />
            <em>
              soft / bold
              <br />
              human
            </em>
          </>
        )}
        {board.kind === "film" && (
          <>
            <div className="filmstrip">
              <Film size="1.5em" aria-hidden="true" />
            </div>
            <b>
              SPRING
              <br />
              WATCHLIST
            </b>
            <i>
              {Array.from({ length: 5 }, (_, i) => (
                <Star key={i} size="1em" fill="currentColor" aria-hidden="true" />
              ))}
            </i>
          </>
        )}
        {board.kind === "thesis" && (
          <>
            <span>question</span>
            <span>research</span>
            <span>outline</span>
            <svg viewBox="0 0 200 80">
              <path d="M20 60c50-70 90 50 160-20" />
            </svg>
          </>
        )}
        {board.thumbnailUrl && (
          <Image
            unoptimized
            fill
            className="board-thumbnail-image"
            src={board.thumbnailUrl}
            alt=""
            loading="lazy"
          />
        )}
        {opening && (
          <span className="board-thumbnail-loading">
            <Hourglass size="18" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="board-info">
        <div>
          <b>{board.title}</b>
          <small>{board.meta}</small>
        </div>
        <div className="mini-avatars">
          {board.people.map((p, i) => (
            <i className={`av a${i + 1}`} key={i}>
              {p}
            </i>
          ))}
        </div>
      </div>
    </button>
  )
}
