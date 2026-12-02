import { CreateBoard } from "@/components/create-board"

export const metadata = { title: "Create a study board" }

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string | string[] }>
}) {
  const { template } = await searchParams
  const initialTemplate = typeof template === "string" ? template : undefined
  return <CreateBoard key={initialTemplate} initialTemplate={initialTemplate} />
}
