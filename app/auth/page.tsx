import { redirect } from "next/navigation"
import { Auth } from "@/components/auth"
import { getUser } from "@/lib/session"

export const metadata = { title: "Account access" }

function getSafeNextPath(candidate: string | string[] | undefined) {
  const fallback = "/dashboard"
  if (
    typeof candidate !== "string" ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return fallback
  }

  const target = new URL(candidate, "https://fridayboards.invalid")
  if (target.pathname.startsWith("//") || /^\/auth\/?$/.test(target.pathname)) {
    return fallback
  }

  return `${target.pathname}${target.search}${target.hash}`
}

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const [user, { next }] = await Promise.all([getUser(), searchParams])
  const nextPath = getSafeNextPath(next)
  if (user) redirect(nextPath)

  return <Auth nextPath={nextPath} />
}
