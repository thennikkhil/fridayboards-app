import { betterAuth } from "better-auth"
import { mongodbAdapter } from "better-auth/adapters/mongodb"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { mongoClient } from "./db"

const client = mongoClient()

async function sendAuthEmail(to: string, subject: string, text: string) {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!apiKey || !from) throw new Error("Configure RESEND_API_KEY and EMAIL_FROM for auth emails")

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  })
  if (!response.ok) {
    const body: { name?: unknown } | null = await response.json().catch(() => null)
    const errorType =
      typeof body?.name === "string" && /^[a-z][a-z_]{0,63}$/.test(body.name)
        ? body.name
        : "unknown_error"
    const requestId = response.headers.get("x-request-id")
    const requestDetails =
      requestId && /^[\w-]{1,100}$/.test(requestId) ? `, request ID ${requestId}` : ""
    throw new Error(
      `Resend rejected auth email (HTTP ${response.status}, ${errorType}${requestDetails})`,
    )
  }
}

export const auth = betterAuth({
  database: mongodbAdapter(client.db()),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireEmailVerification: true,
    customSyntheticUser() {
      // Better Auth calls this when it would otherwise return a successful-looking duplicate signup response.
      throw new APIError("UNPROCESSABLE_ENTITY", {
        code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
        message: "An account with this email already exists.",
      })
    },
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    async sendResetPassword({ user, url }) {
      await sendAuthEmail(
        user.email,
        "Reset your Fridayboards password",
        `Reset your password using this link:\n\n${url}\n\nThe link expires in one hour. If you didn't request a reset, you can ignore this email.`,
      )
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    async sendVerificationEmail({ user, url }) {
      await sendAuthEmail(
        user.email,
        "Confirm your Fridayboards email",
        `Confirm your email to open Fridayboards:\n\n${url}\n\nIf you didn't request this, you can ignore this email.`,
      )
    },
  },
  socialProviders: process.env.GOOGLE_CLIENT_ID
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        },
      }
    : {},
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-out") {
        ctx.setCookie("ws", "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "lax" })
      }
    }),
  },
  plugins: [nextCookies()],
})
