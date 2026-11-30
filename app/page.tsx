import { redirect } from "next/navigation"
import { Landing } from "@/components/landing"
import { getUser } from "@/lib/session"

export default async function Home() {
  if (await getUser()) redirect("/dashboard")

  return <Landing />
}
