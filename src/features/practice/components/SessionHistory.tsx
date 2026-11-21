import Link from "next/link"
import { getSessionsForUser } from "../db"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowRightIcon, CalendarIcon, CheckCircle2Icon, ClockIcon, PlayIcon, SparklesIcon, XCircleIcon } from "lucide-react"

export async function SessionHistory({ userId }: { userId: string }) {
  const allSessions = await getSessionsForUser(userId)
  const sessions = allSessions.slice(0, 20)

  if (sessions.length === 0) {
    return (
      <Card className="border-dashed p-8 text-center space-y-4">
        <div className="mx-auto size-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
          <SparklesIcon className="size-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-xl font-semibold">No practice sessions yet</h3>
          <p className="text-muted-foreground text-sm max-w-md mx-auto">
            Build your confidence with timed, scored interview questions across DSA, System Design, Operating Systems, Networks, and more.
          </p>
        </div>
        <Button asChild size="lg" className="cursor-pointer">
          <Link href="/app/practice/new">
            <PlayIcon className="mr-2 size-4" />
            Start your first session
          </Link>
        </Button>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {allSessions.length > 20 && (
        <p className="text-xs text-muted-foreground italic">
          Showing latest 20 of {allSessions.length} sessions
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sessions.map(session => {
          const isCompleted = session.status === "completed"
          const isInProgress = session.status === "in_progress"
          const isAbandoned = session.status === "abandoned"

          const domainText =
            !session.domains || session.domains.length === 0
              ? "Mixed Domains"
              : session.domains.map(d => d.toUpperCase()).join(", ")

          const difficultyText =
            session.difficulty == null
              ? "Mixed Difficulty"
              : session.difficulty.charAt(0).toUpperCase() + session.difficulty.slice(1)

          const score = session.overallScore

          return (
            <Card
              key={session.id}
              className={`flex flex-col justify-between transition-colors ${
                isAbandoned ? "opacity-60 bg-muted/20" : "hover:border-primary/40"
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <CardTitle className="text-base font-semibold">
                      {domainText}
                    </CardTitle>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CalendarIcon className="size-3.5" />
                      <span>{session.startedAt.toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}</span>
                      <span>•</span>
                      <span>{session.questionCount} questions</span>
                    </div>
                  </div>

                  {/* Status Badge */}
                  {isCompleted && (
                    <Badge variant="outline" className="border-emerald-600/30 text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20 gap-1">
                      <CheckCircle2Icon className="size-3" />
                      Completed
                    </Badge>
                  )}
                  {isInProgress && (
                    <Badge variant="default" className="gap-1 animate-pulse">
                      <ClockIcon className="size-3" />
                      In Progress
                    </Badge>
                  )}
                  {isAbandoned && (
                    <Badge variant="secondary" className="gap-1 text-muted-foreground">
                      <XCircleIcon className="size-3" />
                      Abandoned
                    </Badge>
                  )}
                </div>
              </CardHeader>

              <CardContent className="py-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Difficulty:</span>
                  <span className="font-medium">{difficultyText}</span>
                </div>
                <div className="flex items-center justify-between text-sm mt-1">
                  <span className="text-muted-foreground">Score:</span>
                  {score != null ? (
                    <span
                      className={`font-bold ${
                        score >= 7
                          ? "text-emerald-600 dark:text-emerald-400"
                          : score >= 4
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {score.toFixed(1)} / 10
                    </span>
                  ) : (
                    <span className="text-muted-foreground text-xs">—</span>
                  )}
                </div>
              </CardContent>

              <CardFooter className="pt-3 border-t">
                {isCompleted && (
                  <Button asChild variant="outline" size="sm" className="w-full cursor-pointer justify-between">
                    <Link href={`/app/practice/${session.id}/report`}>
                      <span>View Report</span>
                      <ArrowRightIcon className="size-4" />
                    </Link>
                  </Button>
                )}
                {isInProgress && (
                  <Button asChild size="sm" className="w-full cursor-pointer justify-between">
                    <Link href={`/app/practice/${session.id}`}>
                      <span>Resume Session</span>
                      <ArrowRightIcon className="size-4" />
                    </Link>
                  </Button>
                )}
                {isAbandoned && (
                  <span className="text-xs text-muted-foreground italic w-full text-center">
                    Session abandoned
                  </span>
                )}
              </CardFooter>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
