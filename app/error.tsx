"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"

export default function ErrorPage({ retry }: { retry: () => void }) {
  const message = "Couldn’t finish loading this page. Please try again."
  useErrorToast(message)
  return (
    <main>
      <p role="alert">{message}</p>
      <button className="ink-btn" onClick={retry}>
        Try again
      </button>
    </main>
  )
}
