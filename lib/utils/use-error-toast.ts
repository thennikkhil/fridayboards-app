import { useEffect, useId } from "react"
import { toast } from "sonner"

export function useErrorToast(message?: string) {
  const id = useId()
  useEffect(() => {
    if (message) toast.error(message, { id })
  }, [id, message])
}
