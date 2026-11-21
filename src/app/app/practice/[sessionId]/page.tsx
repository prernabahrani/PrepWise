import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"
import { getSessionWithAttempts } from "@/features/practice/db"
import { userOwnsSession } from "@/features/practice/permissions"
import { PracticeRunner } from "@/features/practice/components/PracticeRunner"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { AlertCircleIcon, PlayIcon } from "lucide-react"

/**
 * Hosting caveat note:
 * On Vercel Hobby plan, serverless function maxDuration is capped at 60s.
 * Evaluating 5-10 questions in parallel with concurrency 3 fits within ~15-30s.
 * For longer evaluation workloads on Pro/Enterprise, maxDuration can be raised up to 300s.
 */
export const maxDuration = 60

export default async function PracticeSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>
}) {
  const { sessionId } = await params
  const { userId, redirectToSignIn } = await getCurrentUser()
  if (userId == null) return redirectToSignIn()

  const session = await getSessionWithAttempts(sessionId, userId)
  if (!session || !userOwnsSession(session.userId, userId)) {
    return notFound()
  }

  // If already completed, redirect directly to report
  if (session.status === "completed") {
    redirect(`/app/practice/${sessionId}/report`)
  }

  // If abandoned, display friendly message and link to start a new session
  if (session.status === "abandoned") {
    return (
      <div className="container max-w-lg my-16">
        <Card className="text-center p-6 space-y-4">
          <div className="mx-auto size-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
            <AlertCircleIcon className="size-6" />
          </div>
          <CardHeader className="p-0">
            <CardTitle className="text-xl">Session Abandoned</CardTitle>
          </CardHeader>
          <CardContent className="p-0 text-sm text-muted-foreground">
            This practice session was previously abandoned or timed out after the grace period. You can start a fresh session anytime.
          </CardContent>
          <CardFooter className="p-0 pt-4 flex justify-center">
            <Button asChild size="lg" className="cursor-pointer">
              <Link href="/app/practice/new">
                <PlayIcon className="mr-2 size-4" />
                Start New Practice Session
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    )
  }

  return <PracticeRunner sessionId={sessionId} />
}
