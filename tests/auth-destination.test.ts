import { describe, expect, it, vi } from "vitest"
import AuthPage from "@/app/auth/page"
import { getUser } from "@/lib/session"
import { redirect } from "next/navigation"

vi.mock("@/lib/session", () => ({ getUser: vi.fn() }))
vi.mock("@/components/auth", () => ({ Auth: () => null }))
vi.mock("next/navigation", () => ({
  redirect: vi.fn((target: string) => {
    throw new Error(target)
  }),
}))

describe("auth destination", () => {
  it.each([
    ["/join/sample", "/join/sample"],
    ["/join/board/sample", "/join/board/sample"],
    ["https://example.com", "/dashboard"],
    ["//example.com", "/dashboard"],
    ["/nested/..//example.com", "/dashboard"],
    ["/auth?next=/dashboard", "/dashboard"],
  ])("handles %s before and after sign-in", async (next, destination) => {
    vi.mocked(getUser).mockResolvedValueOnce(null)
    const searchParams = Promise.resolve({ next })
    await expect(AuthPage({ searchParams })).resolves.toMatchObject({
      props: { nextPath: destination },
    })
    vi.mocked(getUser).mockResolvedValueOnce({} as NonNullable<Awaited<ReturnType<typeof getUser>>>)
    await expect(AuthPage({ searchParams })).rejects.toThrow(destination)
    expect(redirect).toHaveBeenLastCalledWith(destination)
  })
})
