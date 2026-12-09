import { routeHandler } from "@/lib/route-handler"
import { auth } from "@/lib/auth"
import { toNextJsHandler } from "better-auth/next-js"
const handlers = toNextJsHandler(auth)

export const GET = routeHandler("auth", "Authentication unavailable.", handlers.GET)
export const POST = routeHandler("auth", "Authentication unavailable.", handlers.POST)
