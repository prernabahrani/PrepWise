"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { retryFailedEvaluations } from "../actions"
import { Button } from "@/components/ui/button"
import { LoadingSwap } from "@/components/ui/loading-swap"
import { RefreshCwIcon } from "lucide-react"

export function RetryEvaluationsButton({ sessionId }: { sessionId: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const handleRetry = () => {
    startTransition(async () => {
      const res = await retryFailedEvaluations(sessionId)
      if (res.error) {
        toast.error(res.message)
        return
      }
      toast.success("Evaluations retried successfully!")
      router.refresh()
    })
  }

  return (
    <Button
      onClick={handleRetry}
      disabled={isPending}
      variant="outline"
      size="sm"
      className="cursor-pointer gap-1.5"
    >
      <LoadingSwap isLoading={isPending}>
        <div className="flex items-center gap-1.5">
          <RefreshCwIcon className="size-3.5" />
          <span>Retry evaluation</span>
        </div>
      </LoadingSwap>
    </Button>
  )
}
