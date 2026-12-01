import type { Metadata } from "next"
import { PasswordReset } from "@/components/password-reset"

export const metadata: Metadata = {
  title: "Reset your password | Fridayboards",
  referrer: "origin",
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string | string[] }>
}) {
  const { token, error } = await searchParams

  return (
    <main className="auth-form-wrap min-h-screen bg-[var(--paper)]">
      <PasswordReset
        token={typeof token === "string" ? token : undefined}
        invalid={Boolean(error)}
      />
    </main>
  )
}
