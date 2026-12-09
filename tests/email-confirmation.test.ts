import { expect, it, vi } from "vitest"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { acceptCorrectPassword, isLoginLocked, recordLoginFailure } from "../lib/login-attempts"

vi.mock("server-only", () => ({}))

vi.mock("../lib/login-attempts", () => ({
  acceptCorrectPassword: vi.fn(async () => true),
  isLoginLocked: vi.fn(async () => false),
  recordLoginFailure: vi.fn(async () => false),
}))

vi.mock("../lib/db", () => ({ mongoClient: () => ({ db: () => ({}) }) }))

async function setupAuth() {
  const { auth } = await import("../lib/auth")
  const origin = "http://localhost:3000"
  const server = betterAuth({
    ...auth.options,
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    baseURL: origin,
    secret: "test-only-secret-for-verification-flow-123456789",
    plugins: [],
  })
  vi.stubEnv("RESEND_API_KEY", "test-only")
  vi.stubEnv("EMAIL_FROM", "boards@example.test")
  const send = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(async () =>
    Response.json({ id: "test" }),
  )
  vi.stubGlobal("fetch", send)
  const post = (path: string, body: object) =>
    server.handler(
      new Request(origin + "/api/auth/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", origin },
        body: JSON.stringify(body),
      }),
    )

  return { origin, server, send, post }
}

it("requires email confirmation and preserves the destination when resending the link", async () => {
  const { server, send, post } = await setupAuth()
  const credentials = {
    email: "user@example.test",
    password: "test-password",
    callbackURL: "/join/invite",
  }

  try {
    const signup = await post("sign-up/email", { ...credentials, name: "Test" })
    expect(signup.status).toBe(200)
    expect((await signup.json()).token).toBeNull()
    const signin = await post("sign-in/email", credentials)
    expect((await signin.json()).code).toBe("EMAIL_NOT_VERIFIED")
    expect(send).toHaveBeenCalledTimes(2)
    const message = JSON.parse(String(send.mock.calls[1][1].body))
    expect(message.to).toEqual([credentials.email])
    const link = message.text.split("\n\n")[1]
    const confirmed = await server.handler(new Request(link))
    expect(confirmed.headers.get("location")).toBe(credentials.callbackURL)
    expect(confirmed.headers.get("set-cookie")).toContain("session_token")
    expect((await post("sign-in/email", credentials)).status).toBe(200)

    const duplicate = await post("sign-up/email", {
      ...credentials,
      email: credentials.email.toUpperCase(),
      name: "Test",
    })
    expect(duplicate.status).toBe(422)
    expect(await duplicate.json()).toHaveProperty("code", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL")
    expect(send).toHaveBeenCalledTimes(2)
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

it("resets a verified account password, consumes the link, and revokes the prior session", async () => {
  const { origin, server, send, post } = await setupAuth()
  const credentials = { email: "user@example.test", password: "test-password" }

  try {
    expect((await post("sign-up/email", { ...credentials, name: "Test" })).status).toBe(200)
    const confirmation = JSON.parse(String(send.mock.calls[0][1].body)).text.split("\n\n")[1]
    await server.handler(new Request(confirmation))
    const login = await post("sign-in/email", credentials)
    const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? ""
    expect(cookie).toContain("session_token")
    const getSession = () =>
      server.handler(
        new Request(origin + "/api/auth/get-session", {
          headers: { cookie },
        }),
      )
    expect(await (await getSession()).json()).toHaveProperty("user.email", credentials.email)

    const resetRequest = await post("request-password-reset", {
      email: credentials.email,
      redirectTo: "/reset-password",
    })
    const unknownRequest = await post("request-password-reset", {
      email: "unknown@example.test",
      redirectTo: "/reset-password",
    })
    expect(await resetRequest.json()).toEqual(await unknownRequest.json())
    expect(send).toHaveBeenCalledTimes(2)
    const resetLink = JSON.parse(String(send.mock.calls[1][1].body)).text.split("\n\n")[1]
    const callback = await server.handler(new Request(resetLink))
    const destination = new URL(callback.headers.get("location") ?? "", origin)
    expect(destination.pathname).toBe("/reset-password")
    const token = destination.searchParams.get("token")
    expect(token).toBeTruthy()

    const newPassword = "new-test-password"
    expect((await post("reset-password", { token, newPassword })).status).toBe(200)
    expect((await post("reset-password", { token, newPassword })).status).toBe(400)
    expect(await (await getSession()).json()).toBeNull()
    expect((await post("sign-in/email", credentials)).status).toBe(401)
    expect((await post("sign-in/email", { ...credentials, password: newPassword })).status).toBe(
      200,
    )
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

it("expires the session and workspace cookies and rejects the old session after sign-out", async () => {
  const { origin, server, send, post } = await setupAuth()
  try {
    await post("sign-up/email", {
      name: "Test",
      email: "user@example.test",
      password: "test-password",
    })
    const link = JSON.parse(String(send.mock.calls[0][1].body)).text.split("\n\n")[1]
    const confirmed = await server.handler(new Request(link))
    const session = confirmed.headers
      .getSetCookie()
      .find((value) => value.includes("session_token="))
      ?.split(";")[0]
    expect(session).toBeTruthy()
    const cookie = session + "; ws=test-workspace"
    const sessionRequest = () =>
      server.handler(new Request(origin + "/api/auth/get-session", { headers: { cookie } }))
    expect(await (await sessionRequest()).json()).toHaveProperty("user.name", "Test")
    const response = await server.handler(
      new Request(origin + "/api/auth/sign-out", {
        method: "POST",
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: "{}",
      }),
    )
    expect(response.status).toBe(200)
    const expired = response.headers.getSetCookie().filter((value) => /Max-Age=0/i.test(value))
    expect(expired.some((value) => value.includes("session_token="))).toBe(true)
    expect(expired.some((value) => value.startsWith("ws=") && value.includes("Path=/"))).toBe(true)
    expect(await (await sessionRequest()).json()).toBeNull()
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

it("shows the lockout on the fifth password failure and rejects a correct password while locked", async () => {
  const { post, server, send } = await setupAuth()
  const credentials = { email: "lock@example.test", password: "test-password" }
  try {
    await post("sign-up/email", { name: "Test", ...credentials })
    const link = JSON.parse(String(send.mock.calls[0][1].body)).text.split("\n\n")[1]
    await server.handler(new Request(link))

    for (let attempt = 1; attempt <= 5; attempt++) {
      vi.mocked(recordLoginFailure).mockResolvedValueOnce(attempt === 5)
      const result = await post("sign-in/email", { ...credentials, password: "wrong-password" })
      expect(result.status).toBe(attempt === 5 ? 429 : 401)
      if (attempt === 5)
        expect(await result.json()).toMatchObject({
          code: "LOGIN_ATTEMPTS_EXCEEDED",
          message: "Maximum attempts reached. Try again in 24 hours.",
        })
    }
    vi.mocked(isLoginLocked).mockResolvedValueOnce(true)
    const locked = await post("sign-in/email", credentials)
    expect(locked.status).toBe(429)
    expect(locked.headers.get("set-cookie")).toBeNull()

    vi.mocked(acceptCorrectPassword).mockResolvedValueOnce(false)
    expect((await post("sign-in/email", credentials)).status).toBe(429)
    expect((await post("sign-in/email", credentials)).status).toBe(200)
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})
