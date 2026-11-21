import { KpiResults, InterviewStatsResult } from "../queries"
import { ACCURACY_THRESHOLD, READINESS_TOOLTIP_DESCRIPTION } from "../constants"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  AwardIcon,
  CheckCircle2Icon,
  ClockIcon,
  HelpCircleIcon,
  MicIcon,
  SparklesIcon,
  TargetIcon,
  ZapIcon,
} from "lucide-react"

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  const mins = Math.floor(seconds / 60)
  const remainingSecs = seconds % 60
  if (remainingSecs === 0) return `${mins}m`
  return `${mins}m ${remainingSecs}s`
}

export function KpiCards({
  kpis,
  interviewStats,
}: {
  kpis: KpiResults
  interviewStats: InterviewStatsResult
}) {
  const avgLimit = kpis.avgTimeLimitSeconds
  const avgResponse = kpis.avgResponseSeconds
  const pctOfLimit =
    avgResponse != null && avgLimit != null && avgLimit > 0
      ? Math.round((avgResponse / avgLimit) * 100)
      : null

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* 1. Sessions Completed */}
        <Card className="bg-card">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Sessions Completed
            </CardTitle>
            <CheckCircle2Icon className="size-4 text-primary" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold tracking-tight">
              {kpis.sessionsCompleted}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Timed practice runs
            </p>
          </CardContent>
        </Card>

        {/* 2. Questions Answered */}
        <Card className="bg-card">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Questions Answered
            </CardTitle>
            <TargetIcon className="size-4 text-chart-2" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold tracking-tight">
              {kpis.questionsAnswered}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Total graded attempts
            </p>
          </CardContent>
        </Card>

        {/* 3. Average Score */}
        <Card className="bg-card">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Average Score
            </CardTitle>
            <AwardIcon className="size-4 text-chart-4" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold tracking-tight">
              {kpis.avgScore != null ? `${kpis.avgScore.toFixed(1)}/10` : "—"}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Across graded attempts
            </p>
          </CardContent>
        </Card>

        {/* 4. Average Response Time */}
        <Card className="bg-card">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Avg Response Time
            </CardTitle>
            <ClockIcon className="size-4 text-chart-3" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold tracking-tight">
              {avgResponse != null ? `${avgResponse}s` : "—"}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {pctOfLimit != null && avgLimit != null
                ? `${pctOfLimit}% of ${avgLimit}s limit`
                : "Per question"}
            </p>
          </CardContent>
        </Card>

        {/* 5. Accuracy Rate */}
        <Card className="bg-card">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-1">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Accuracy Rate
              </CardTitle>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Accuracy rate info"
                    className="text-muted-foreground/70 hover:text-foreground cursor-help"
                  >
                    <HelpCircleIcon className="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs">
                  Percentage of attempts scoring {ACCURACY_THRESHOLD}+ out of 10.
                  Timed out or unanswered questions are counted in the denominator.
                </TooltipContent>
              </Tooltip>
            </div>
            <ZapIcon className="size-4 text-chart-5" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold tracking-tight">
              {kpis.accuracyRate != null
                ? `${Math.round(kpis.accuracyRate * 100)}%`
                : "—"}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Score ≥ {ACCURACY_THRESHOLD}/10
            </p>
          </CardContent>
        </Card>

        {/* 6. Readiness Score */}
        <Card className="bg-card">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-1">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Readiness Score
              </CardTitle>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Readiness score explanation"
                    className="text-muted-foreground/70 hover:text-foreground cursor-help"
                  >
                    <HelpCircleIcon className="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs space-y-1">
                  <p className="font-semibold">Interview Readiness Indicator</p>
                  <p>{READINESS_TOOLTIP_DESCRIPTION}</p>
                  {kpis.readiness && (
                    <div className="pt-1 border-t text-[11px] text-muted-foreground space-y-0.5">
                      <div>Recent 5 avg: {kpis.readiness.recentAvg ?? "N/A"}/10</div>
                      <div>
                        Domain breadth: {kpis.readiness.domainsCovered}/7 domains (
                        {Math.round(kpis.readiness.coverage * 100)}%)
                      </div>
                      <div className="italic text-[10px] pt-0.5">
                        Note: Indicator only, not a prediction or guarantee.
                      </div>
                    </div>
                  )}
                </TooltipContent>
              </Tooltip>
            </div>
            <SparklesIcon className="size-4 text-primary" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold tracking-tight">
              {kpis.readiness?.value != null ? `${kpis.readiness.value}` : "—"}
              {kpis.readiness?.value != null && (
                <span className="text-sm font-normal text-muted-foreground">/100</span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {kpis.readiness?.value != null ? "Preparedness indicator" : "Need completed sessions"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Voice interviews summary banner */}
      {interviewStats.count > 0 && (
        <div className="flex items-center justify-between text-xs px-3.5 py-2 rounded-lg bg-muted/50 border text-muted-foreground">
          <div className="flex items-center gap-2">
            <MicIcon className="size-4 text-primary shrink-0" />
            <span>
              Voice Mock Interviews: <strong className="text-foreground">{interviewStats.count}</strong> completed
            </span>
          </div>
          <div>
            Total speaking practice:{" "}
            <strong className="text-foreground">
              {formatSeconds(interviewStats.totalDurationSeconds)}
            </strong>
          </div>
        </div>
      )}
    </div>
  )
}
