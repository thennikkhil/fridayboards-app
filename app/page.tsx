import { redirect } from "next/navigation"
import { Landing } from "@/components/landing"
import { getUser } from "@/lib/session"

export const metadata = { title: "A whiteboard for study groups" }

export default async function Home() {
  if (await getUser()) redirect("/dashboard")

  return <Landing />
}
