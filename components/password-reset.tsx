"use client"

import { useErrorToast } from "@/lib/utils/use-error-toast"
import { Logo } from "./ui-kit"
import Link from "next/link"
import { useState, type FormEvent } from "react"
import { authClient } from "@/lib/auth-client"

export function PasswordReset({ token, invalid }: { token?: string; invalid: boolean }) {
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState<"requested" | "reset" | null>(null)
  const [expired, setExpired] = useState(invalid)
  const [error, setError] = useState("")
  useErrorToast(error || (expired ? "This link is invalid or expired." : undefined))
  const resetting = Boolean(token) && !expired

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || submitted) return

    const fields = new FormData(event.currentTarget)
    const newPassword = String(fields.get("password") ?? "")
    if (resetting && newPassword !== fields.get("confirmation")) {
      setError("The passwords must match.")
      return
    }

    setBusy(true)
    setError("")
    try {
      const result = resetting
        ? await authClient.resetPassword({ token, newPassword })
        : await authClient.requestPasswordReset({
            email: String(fields.get("email") ?? "").trim(),
            redirectTo: "/reset-password",
          })

      if (result.error?.code === "INVALID_TOKEN" && resetting) {
        setExpired(true)
      } else if (result.error?.status === 429) {
        setError("Too many attempts. Try again in a minute.")
      } else if (result.error) {
        setError("Something went wrong. Please try again.")
      } else {
        setSubmitted(resetting ? "reset" : "requested")
        if (resetting) window.history.replaceState(null, "", "/reset-password")
      }
    } catch {
      setError("Something went wrong. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="auth-form">
      <Logo />
      <h1>{resetting ? "Set a new password" : "Reset your password"}</h1>
      {submitted ? (
        <p role="status">
          {submitted === "reset"
            ? "Your password has been updated. Sign in with your new password."
            : "If there’s an account for that email, you’ll receive a reset link."}
        </p>
      ) : (
        <>
          <p>
            {resetting
              ? "Choose a password with at least 8 characters."
              : "Enter your email address to request a password reset link."}
          </p>
          {expired && <p role="alert">This link is invalid or expired. Request a new one below.</p>}
          <form method="post" onSubmit={submit} key={resetting ? "change" : "request"}>
            {resetting ? (
              <>
                <label>
                  New password
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                  />
                </label>
              </>
            ) : (
              <label>
                Email address
                <input name="email" type="email" autoComplete="email" required />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="ink-btn auth-submit" disabled={busy}>
              {busy ? "Please wait…" : resetting ? "Update password" : "Send reset link"}
            </button>
          </form>
        </>
      )}
      <p className="switch-auth mt-4">
        <Link className="underline" href="/auth">
          Back to sign in
        </Link>
      </p>
    </section>
  )
}
