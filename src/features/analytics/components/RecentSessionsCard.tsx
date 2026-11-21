import Link from "next/link"
import { RecentSessionItem } from "../queries"
import { DOMAIN_LABELS } from "../constants"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ArrowUpRightIcon, HistoryIcon, PlayIcon } from "lucide-react"

function formatSessionDate(date: Date | null): string {
  if (!date) return "Recently"
  try {
    const d = new Date(date)
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return "Recently"
  }
}

function getScoreColorClass(score: number | null): string {
  if (score == null) return "text-muted-foreground"
  if (score >= 7) return "text-emerald-500 dark:text-emerald-400 font-bold"
  if (score >= 5) return "text-amber-500 dark:text-amber-400 font-bold"
  return "text-destructive font-bold"
}

export function RecentSessionsCard({ sessions }: { sessions: RecentSessionItem[] }) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
            <HistoryIcon className="size-4 text-primary" />
            Recent Practice Sessions
          </CardTitle>
          <Button asChild variant="ghost" size="sm" className="h-7 text-xs cursor-pointer">
            <Link href="/app/practice">
              View All
              <ArrowUpRightIcon className="size-3.5 ml-1" />
            </Link>
          </Button>
        </div>
        <CardDescription className="text-xs mt-0.5">
          History of recently completed or submitted practice test runs
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 pb-4">
        {sessions.length === 0 ? (
          <div className="p-6 text-center border border-dashed rounded-lg bg-muted/20">
            <p className="text-xs text-muted-foreground">
              No recent session history available.
            </p>
            <Button asChild size="sm" className="mt-3 text-xs cursor-pointer">
              <Link href="/app/practice/new">
                <PlayIcon className="size-3 mr-1.5" />
                Start your first session
              </Link>
            </Button>
          </div>
        ) : (
          <div className="divide-y text-xs">
            {sessions.map(s => {
              const isCompleted = s.status === "completed"
              return (
                <div
                  key={s.sessionId}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-muted/30 px-2 rounded-md transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">
                        {formatSessionDate(s.completedAt)}
                      </span>
                      <Badge
                        variant={isCompleted ? "secondary" : "outline"}
                        className="text-[10px] uppercase font-semibold tracking-wide py-0 px-1.5"
                      >
                        {s.status}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {s.questionCount} {s.questionCount === 1 ? "question" : "questions"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {s.domains.map(d => (
                        <span
                          key={d}
                          className="inline-block px-1.5 py-0.5 rounded bg-muted text-[10px] text-muted-foreground"
                        >
                          {DOMAIN_LABELS[d]}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 self-end sm:self-center">
                    <div className="text-right">
                      <span className="text-[11px] text-muted-foreground block">
                        Overall Score
                      </span>
                      <span className={`text-sm font-mono ${getScoreColorClass(s.overallScore)}`}>
                        {s.overallScore != null ? `${s.overallScore.toFixed(1)}/10` : "—"}
                      </span>
                    </div>

                    {isCompleted ? (
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs px-2.5 cursor-pointer hover:bg-primary hover:text-primary-foreground"
                      >
                        <Link href={`/app/practice/${s.sessionId}/report`}>
                          Report
                          <ArrowUpRightIcon className="size-3 ml-1" />
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs px-2.5 cursor-pointer text-muted-foreground"
                      >
                        <Link href={`/app/practice/${s.sessionId}`}>
                          View
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
