"use client"

import Link from "next/link"
import { useErrorToast } from "@/lib/utils/use-error-toast"

export default function ErrorPage({ retry }: { retry: () => void }) {
  const message = "Couldn’t finish loading this page. Please try again."
  useErrorToast(message)
  return (
    <main className="page-message">
      <h1>Page couldn’t load</h1>
      <p role="alert">{message}</p>
      <button className="ink-btn" onClick={retry}>
        Try again
      </button>
      <Link href="/">Go home</Link>
    </main>
  )
}
