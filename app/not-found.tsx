import Link from "next/link"

export default function NotFound() {
  return (
    <main className="page-message">
      <h1>Page not found</h1>
      <p>If someone shared this link with you, ask them to send it again.</p>
      <Link className="ink-btn" href="/">
        Go home
      </Link>
    </main>
  )
}
