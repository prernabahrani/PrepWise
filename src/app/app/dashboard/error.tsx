"use client"

import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { AlertCircleIcon, RotateCcwIcon } from "lucide-react"

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Dashboard error:", error)
  }, [error])

  return (
    <div className="container max-w-lg my-16 mx-auto text-center space-y-4 px-4">
      <div className="size-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
        <AlertCircleIcon className="size-6" />
      </div>
      <h2 className="text-xl font-bold tracking-tight">
        Failed to load analytics dashboard
      </h2>
      <p className="text-xs text-muted-foreground">
        We encountered an error while aggregating your performance metrics. This may be due to a temporary database connection issue.
      </p>
      <div className="pt-2">
        <Button onClick={() => reset()} className="cursor-pointer">
          <RotateCcwIcon className="size-4 mr-2" />
          Try Again
        </Button>
      </div>
    </div>
  )
}
