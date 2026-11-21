import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"
import { getSessionWithAttempts } from "@/features/practice/db"
import { userOwnsSession } from "@/features/practice/permissions"
import {
  SEMANTIC_CEILING,
  SEMANTIC_FLOOR,
  WEIGHTS,
} from "@/services/ai/evaluation/config"
import { MarkdownRenderer } from "@/components/MarkdownRenderer"
import { RetryEvaluationsButton } from "@/features/practice/components/RetryEvaluationsButton"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  AwardIcon,
  CheckCircle2Icon,
  ClockIcon,
  InfoIcon,
  PlayIcon,
  SparklesIcon,
  TimerIcon,
} from "lucide-react"

export default async function PracticeReportPage({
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

  // If session is still in progress, redirect to runner
  if (session.status === "in_progress") {
    redirect(`/app/practice/${sessionId}`)
  }

  const attempts = session.attempts
  const totalQuestions = session.questionCount
  const overallScore = session.overallScore ?? 0
  const scorePercent = Math.round(overallScore * 10)

  // Timing statistics
  const totalTimeAllowedSeconds = session.questionCount * session.secondsPerQuestion
  const totalTimeUsedSeconds = attempts.reduce(
    (acc, a) => acc + (a.timeTakenSeconds ?? 0),
    0
  )
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}m ${s < 10 ? "0" : ""}${s}s`
  }

  const timedOutCount = attempts.filter(a => a.timedOut).length
  const unansweredCount = attempts.filter(
    a => !a.answerText || a.answerText.trim().length === 0
  ).length
  const hasFailedEvaluations = attempts.some(a => a.evaluationStatus === "failed" || a.evaluationStatus === "pending")

  // Domain & difficulty display labels
  const domainText =
    !session.domains || session.domains.length === 0
      ? "Mixed Domains"
      : session.domains.map(d => d.toUpperCase()).join(", ")

  const difficultyText =
    session.difficulty == null
      ? "Mixed"
      : session.difficulty.charAt(0).toUpperCase() + session.difficulty.slice(1)

  // Aggregate missed keywords grouped by domain / subtopic
  const missedByGroup = new Map<string, { count: number; keywords: Set<string> }>()
  for (const a of attempts) {
    const key = `${a.bankQuestion.domain.toUpperCase()} • ${a.bankQuestion.subtopic}`
    const existing = missedByGroup.get(key) ?? { count: 0, keywords: new Set<string>() }
    for (const kw of a.missedKeywords ?? []) {
      existing.keywords.add(kw)
      existing.count += 1
    }
    if (existing.keywords.size > 0) {
      missedByGroup.set(key, existing)
    }
  }

  const sortedMissedGroups = Array.from(missedByGroup.entries()).sort(
    (a, b) => b[1].keywords.size - a[1].keywords.size
  )

  // Extract actionable suggestions / gaps from attempt feedbacks
  const reviewSuggestions: string[] = []
  for (const a of attempts) {
    if (a.feedback) {
      const lines = a.feedback.split("\n")
      for (const line of lines) {
        const trimmed = line.trim()
        if (
          trimmed.startsWith("- ") &&
          !reviewSuggestions.includes(trimmed.slice(2)) &&
          trimmed.length > 5
        ) {
          reviewSuggestions.push(trimmed.slice(2))
        }
      }
    }
  }

  return (
    <div className="container max-w-4xl my-6 space-y-8">
      {/* Navigation & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Button asChild variant="ghost" size="sm" className="-ml-3 cursor-pointer">
              <Link href="/app/practice">
                <ArrowLeftIcon className="mr-1.5 size-4" />
                Practice Sessions
              </Link>
            </Button>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            Session Performance Report
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Completed on {session.completedAt?.toLocaleDateString(undefined, {
              dateStyle: "medium",
            })} • {domainText} • {difficultyText}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button asChild size="default" className="cursor-pointer">
            <Link href="/app/practice/new">
              <PlayIcon className="mr-2 size-4" />
              Practice Again
            </Link>
          </Button>
        </div>
      </div>

      {/* Global Evaluation Alert (if any failed) */}
      {hasFailedEvaluations && (
        <Card className="border-amber-500/50 bg-amber-500/10">
          <CardContent className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AlertCircleIcon className="size-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="text-sm">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  Some question evaluations did not complete
                </p>
                <p className="text-amber-800 dark:text-amber-300 text-xs">
                  A transient AI rate limit or network error occurred during scoring. You can retry now without losing any data.
                </p>
              </div>
            </div>
            <RetryEvaluationsButton sessionId={sessionId} />
          </CardContent>
        </Card>
      )}

      {/* Executive Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold">Overall Score</CardDescription>
            <CardTitle className="text-3xl font-extrabold flex items-baseline gap-2">
              <span
                className={
                  overallScore >= 7
                    ? "text-emerald-600 dark:text-emerald-400"
                    : overallScore >= 4
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-rose-600 dark:text-rose-400"
                }
              >
                {overallScore.toFixed(1)}
              </span>
              <span className="text-muted-foreground text-sm font-normal">/ 10 ({scorePercent}%)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <AwardIcon className="size-3.5" />
              <span>Multi-layer weighted average</span>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold">Time Used</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {formatTime(totalTimeUsedSeconds)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <TimerIcon className="size-3.5" />
              <span>Allowed: {formatTime(totalTimeAllowedSeconds)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold">Questions</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {totalQuestions} Total
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <CheckCircle2Icon className="size-3.5 text-emerald-500" />
              <span>{totalQuestions - unansweredCount} answered</span>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold">Pacing / Timeouts</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {timedOutCount} Timed Out
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <ClockIcon className="size-3.5 text-muted-foreground" />
              <span>{unansweredCount} unanswered</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Gaps Summary Section */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <SparklesIcon className="size-5 text-primary" />
            Knowledge Gaps & Topic Review
          </CardTitle>
          <CardDescription>
            Aggregated missed concepts and actionable areas to reinforce before your actual technical interview.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {sortedMissedGroups.length > 0 ? (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Missed Key Concepts By Subtopic:
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sortedMissedGroups.map(([group, data]) => (
                  <div key={group} className="p-3 rounded-lg border bg-muted/30 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{group}</span>
                      <Badge variant="outline" className="text-xs text-rose-600 dark:text-rose-400">
                        {data.keywords.size} missed
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(data.keywords).map(kw => (
                        <Badge
                          key={kw}
                          variant="secondary"
                          className="text-xs bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                        >
                          {kw}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">
              Excellent coverage! You matched all essential keyword concepts across this session.
            </p>
          )}

          {reviewSuggestions.length > 0 && (
            <div className="pt-2 border-t space-y-2">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Actionable Review Checklist:
              </h4>
              <ul className="text-sm space-y-1.5 list-disc list-inside text-muted-foreground">
                {reviewSuggestions.slice(0, 6).map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    <span className="text-foreground font-medium">Review: </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Individual Question Breakdown Cards */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight">Question Breakdown</h2>
          <span className="text-xs text-muted-foreground">
            Ordered 1 to {attempts.length}
          </span>
        </div>

        {attempts.map((attempt, index) => {
          const score = attempt.finalScore ?? 0
          const isFailed = attempt.evaluationStatus === "failed"
          const isPending = attempt.evaluationStatus === "pending"
          const isPartial = attempt.evaluationStatus === "evaluated" && (attempt.semanticScore == null || attempt.llmScore == null)
          // Security assertion: strictly verify attempt was submitted before exposing modelAnswer
          const canViewAnswer = attempt.submittedAt != null

          return (
            <Card key={attempt.id} className="overflow-hidden border shadow-sm">
              <CardHeader className="bg-muted/20 border-b pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base">
                      Question {index + 1} of {attempts.length}
                    </span>
                    <Badge variant="outline" className="text-xs uppercase">
                      {attempt.bankQuestion.domain}
                    </Badge>
                    <Badge variant="secondary" className="text-xs capitalize">
                      {attempt.bankQuestion.difficulty}
                    </Badge>
                    {attempt.timedOut && (
                      <Badge variant="destructive" className="text-xs">
                        Timed Out
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Time: {attempt.timeTakenSeconds ?? 0}s
                    </span>
                    <div className="flex items-center gap-1 font-bold text-lg">
                      <span
                        className={
                          score >= 7
                            ? "text-emerald-600 dark:text-emerald-400"
                            : score >= 4
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400"
                        }
                      >
                        {score.toFixed(1)}
                      </span>
                      <span className="text-muted-foreground text-xs font-normal">/ 10</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <MarkdownRenderer className="text-base font-medium">
                    {attempt.bankQuestion.text}
                  </MarkdownRenderer>
                </div>
              </CardHeader>

              <CardContent className="pt-4 space-y-5">
                {/* User's Answer - Rendered strictly as PLAIN TEXT */}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Your Response
                  </div>
                  <div className="p-3 rounded-lg border bg-background font-mono text-xs md:text-sm whitespace-pre-wrap leading-relaxed text-foreground select-text">
                    {attempt.answerText && attempt.answerText.trim().length > 0 ? (
                      attempt.answerText
                    ) : (
                      <span className="text-muted-foreground italic">
                        (No answer submitted / timed out)
                      </span>
                    )}
                  </div>
                </div>

                {/* Score Components & Configured Weights */}
                <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase">
                    <span>Component Scores</span>
                    <span>Configured Weight</span>
                  </div>

                  {/* Keyword Score */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>Keyword Coverage</span>
                      <span className="font-mono font-medium">
                        {attempt.keywordScore != null ? attempt.keywordScore.toFixed(1) : "0.0"} / 10
                        <span className="text-muted-foreground ml-1">({Math.round(WEIGHTS.keyword * 100)}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all"
                        style={{ width: `${Math.min(100, ((attempt.keywordScore ?? 0) / 10) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Semantic Score */}
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-xs">
                      <span>Semantic Similarity</span>
                      <span className="font-mono font-medium">
                        {attempt.semanticScore != null ? attempt.semanticScore.toFixed(1) : "—"} / 10
                        <span className="text-muted-foreground ml-1">({Math.round(WEIGHTS.semantic * 100)}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full transition-all"
                        style={{ width: `${Math.min(100, ((attempt.semanticScore ?? 0) / 10) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* LLM Score */}
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-xs">
                      <span>AI Technical Rubric</span>
                      <span className="font-mono font-medium">
                        {attempt.llmScore != null ? attempt.llmScore.toFixed(1) : "—"} / 10
                        <span className="text-muted-foreground ml-1">({Math.round(WEIGHTS.llm * 100)}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-purple-500 rounded-full transition-all"
                        style={{ width: `${Math.min(100, ((attempt.llmScore ?? 0) / 10) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {isPartial && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 italic pt-1">
                      * Partial evaluation: weights were dynamically renormalized across active components.
                    </p>
                  )}
                </div>

                {/* Keyword Analysis Badges */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Keyword Analysis
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(attempt.matchedKeywords ?? []).map(kw => (
                      <Badge
                        key={kw}
                        variant="secondary"
                        className="text-xs bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                      >
                        ✓ {kw}
                      </Badge>
                    ))}
                    {(attempt.missedKeywords ?? []).map(kw => (
                      <Badge
                        key={kw}
                        variant="secondary"
                        className="text-xs bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                      >
                        ✗ {kw}
                      </Badge>
                    ))}
                  </div>
                </div>

                {/* AI Evaluator Feedback */}
                {attempt.feedback && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Feedback & Recommendations
                    </div>
                    <div className="p-3.5 rounded-lg border bg-muted/10 text-sm">
                      <MarkdownRenderer>{attempt.feedback}</MarkdownRenderer>
                    </div>
                  </div>
                )}

                {/* Failed Attempt Status & Retry */}
                {(isFailed || isPending) && (
                  <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20 flex items-center justify-between gap-2">
                    <div className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                      Evaluation incomplete for this question.
                    </div>
                    <RetryEvaluationsButton sessionId={sessionId} />
                  </div>
                )}

                {/* Collapsible Model Answer - strictly restricted to submitted attempts */}
                {canViewAnswer && (
                  <Accordion type="single" collapsible className="w-full">
                    <AccordionItem value="model-answer" className="border-b-0">
                      <AccordionTrigger className="text-xs font-semibold uppercase tracking-wider text-primary py-2 hover:no-underline">
                        View Exemplar Model Answer
                      </AccordionTrigger>
                      <AccordionContent className="p-4 rounded-lg border bg-muted/30 text-sm leading-relaxed mt-2">
                        <MarkdownRenderer>
                          {attempt.bankQuestion.modelAnswer}
                        </MarkdownRenderer>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* "How this score is calculated" Collapsible */}
      <Card className="border bg-muted/20">
        <CardContent className="pt-6">
          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="how-scoring-works" className="border-b-0">
              <AccordionTrigger className="text-sm font-semibold hover:no-underline py-0">
                <div className="flex items-center gap-2">
                  <InfoIcon className="size-4 text-primary" />
                  <span>How your score is calculated</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="pt-4 text-sm text-muted-foreground space-y-3 leading-relaxed">
                <p>
                  Every response is evaluated across three complementary dimensions to produce an objective, calibrated grade from 0 to 10:
                </p>
                <div className="space-y-2">
                  <div>
                    <strong className="text-foreground">
                      1. Keyword Coverage ({Math.round(WEIGHTS.keyword * 100)}%):
                    </strong>{" "}
                    A deterministic suffix-stripping stemmer inspects your answer for foundational terminology and technical concepts specified for the question.
                  </div>
                  <div>
                    <strong className="text-foreground">
                      2. Semantic Similarity ({Math.round(WEIGHTS.semantic * 100)}%):
                    </strong>{" "}
                    High-dimensional vector embeddings (via Gemini) compute cosine similarity against the exemplar answer. Cosine scores are mapped piecewise-linearly (floor {SEMANTIC_FLOOR.toFixed(2)} → 0, ceiling {SEMANTIC_CEILING.toFixed(2)} → 10) to accurately reflect conceptual alignment.
                  </div>
                  <div>
                    <strong className="text-foreground">
                      3. AI Technical Rubric ({Math.round(WEIGHTS.llm * 100)}%):
                    </strong>{" "}
                    A zero-temperature LLM interviewer assesses technical correctness, clarity of mechanisms, and trade-offs while penalizing factual inaccuracies and prompt-injection attempts.
                  </div>
                </div>
                <p className="text-xs pt-1 italic">
                  Resilience Guarantee: If an AI service encounters a transient rate limit, weights automatically renormalize over successful components so your score remains fair and progress is never blocked.
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </CardContent>
      </Card>

      {/* Bottom Navigation */}
      <div className="flex justify-between items-center pt-4 border-t">
        <Button asChild variant="outline" className="cursor-pointer">
          <Link href="/app/practice">
            <ArrowLeftIcon className="mr-2 size-4" />
            Back to Practice Hub
          </Link>
        </Button>
        <Button asChild size="lg" className="cursor-pointer">
          <Link href="/app/practice/new">
            <PlayIcon className="mr-2 size-4" />
            Start Another Session
          </Link>
        </Button>
      </div>
    </div>
  )
}
