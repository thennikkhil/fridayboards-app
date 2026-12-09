import "server-only"

import { brandName } from "@/lib/brand"
import { betterAuth } from "better-auth"
import { mongodbAdapter } from "better-auth/adapters/mongodb"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { acceptCorrectPassword, isLoginLocked, recordLoginFailure } from "./login-attempts"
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

function loginLocked() {
  return new APIError("TOO_MANY_REQUESTS", {
    code: "LOGIN_ATTEMPTS_EXCEEDED",
    message: "Maximum attempts reached. Try again in 24 hours.",
  })
}

export const auth = betterAuth({
  appName: brandName,
  database: mongodbAdapter(client.db()),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireEmailVerification: true,
    customSyntheticUser() {
      // Tell returning users when their email already has an account.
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
        `Reset your ${brandName} password`,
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
        `Confirm your ${brandName} email`,
        `Confirm your email to open ${brandName}:\n\n${url}\n\nIf you didn't request this, you can ignore this email.`,
      )
    },
  },
  // Allow five submissions through the short per-IP throttle to reach the account lockout.
  rateLimit: { customRules: { "/sign-in/email": { window: 10, max: 10 } } },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email" || typeof ctx.body?.email !== "string") return
      const email = ctx.body.email
      if (await isLoginLocked(email)) throw loginLocked()
      const password = ctx.context.password
      async function verify(input: Parameters<typeof password.verify>[0]) {
        const valid = await password.verify(input)
        if (valid && !(await acceptCorrectPassword(email))) throw loginLocked()
        return valid
      }
      return { context: { context: { password: { ...password, verify } } } }
    }),
    after: createAuthMiddleware(async (ctx) => {
      const result = ctx.context.returned
      if (
        ctx.path === "/sign-in/email" &&
        result instanceof APIError &&
        result.body?.code === "INVALID_EMAIL_OR_PASSWORD" &&
        (await recordLoginFailure(ctx.body.email))
      ) {
        const error = loginLocked()
        return Response.json(error.body, { status: error.statusCode })
      }
      if (ctx.path === "/sign-out") {
        ctx.setCookie("ws", "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "lax" })
      }
    }),
  },
  plugins: [nextCookies()],
})
