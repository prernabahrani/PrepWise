"use client"

import { useEffect } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertCircleIcon, ArrowLeftIcon, RotateCcwIcon } from "lucide-react"

export default function SessionError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Practice session error:", error)
  }, [error])

  return (
    <div className="container max-w-lg my-16">
      <Card className="text-center p-6 space-y-4">
        <div className="mx-auto size-12 rounded-full bg-destructive/10 flex items-center justify-center text-destructive">
          <AlertCircleIcon className="size-6" />
        </div>
        <CardHeader className="p-0">
          <CardTitle className="text-xl">Practice session error</CardTitle>
        </CardHeader>
        <CardContent className="p-0 text-sm text-muted-foreground">
          An error occurred during this session. Your submitted answers and evaluations are stored safely in the database.
        </CardContent>
        <CardFooter className="p-0 pt-4 flex justify-center gap-3">
          <Button onClick={reset} variant="outline" className="cursor-pointer">
            <RotateCcwIcon className="mr-2 size-4" />
            Reload session
          </Button>
          <Button asChild className="cursor-pointer">
            <Link href="/app/practice">
              <ArrowLeftIcon className="mr-2 size-4" />
              Back to Hub
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
