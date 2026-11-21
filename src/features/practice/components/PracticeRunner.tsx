"use client"

import { useCallback, useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  abandonPracticeSession,
  finishSession,
  getCurrentQuestion,
  submitAnswer,
} from "../actions"
import { MAX_ANSWER_CHARS } from "@/services/ai/evaluation/config"
import { MarkdownRenderer } from "@/components/MarkdownRenderer"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { LoadingSwap } from "@/components/ui/loading-swap"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  AlertTriangleIcon,
  ClockIcon,
  Loader2Icon,
  LogOutIcon,
  RefreshCwIcon,
  SendIcon,
  SparklesIcon,
} from "lucide-react"

interface QuestionAttemptData {
  attemptId: string
  questionText: string
  domain: string
  difficulty: string
  subtopic: string
  orderIndex: number
  total: number
  secondsRemaining: number
}

export function PracticeRunner({ sessionId }: { sessionId: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Runner state: "loading" | "answering" | "submitting" | "finishing" | "finish_failed"
  const [runnerState, setRunnerState] = useState<
    "loading" | "answering" | "submitting" | "finishing" | "finish_failed"
  >("loading")

  const [question, setQuestion] = useState<QuestionAttemptData | null>(null)
  const [answerText, setAnswerText] = useState("")
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [announcement, setAnnouncement] = useState("")

  const deadlineRef = useRef<number | null>(null)
  const autoSubmittedRef = useRef(false)
  const activeAttemptIdRef = useRef<string | null>(null)
  const handleAutoSubmitRef = useRef<() => void>(() => {})

  // Load or advance to next question
  const loadQuestion = useCallback(async () => {
    setRunnerState("loading")
    autoSubmittedRef.current = false

    const res = await getCurrentQuestion(sessionId)
    if (res.error) {
      toast.error(res.message)
      return
    }

    if (res.isCompleted || !res.attempt) {
      // Session questions are done; initiate evaluation
      setRunnerState("finishing")
      return
    }

    setQuestion(res.attempt)
    activeAttemptIdRef.current = res.attempt.attemptId
    setAnswerText("")

    // Establish deadline from server-provided secondsRemaining
    const remaining = Math.max(0, res.attempt.secondsRemaining)
    setSecondsLeft(remaining)
    deadlineRef.current = Date.now() + remaining * 1000

    setRunnerState("answering")
  }, [sessionId])

  // Initial fetch on mount
  useEffect(() => {
    loadQuestion()
  }, [loadQuestion])

  // Timer countdown hook (recomputes from deadline to prevent tab throttling drift)
  useEffect(() => {
    if (runnerState !== "answering" || deadlineRef.current == null) return

    const interval = setInterval(() => {
      if (deadlineRef.current == null) return

      const now = Date.now()
      const remaining = Math.max(0, Math.round((deadlineRef.current - now) / 1000))
      setSecondsLeft(remaining)

      // Milestones for screen-reader announcements
      if (remaining === 60) setAnnouncement("60 seconds remaining")
      if (remaining === 30) setAnnouncement("30 seconds remaining")
      if (remaining === 10) setAnnouncement("10 seconds remaining")

      // Time's up -> trigger auto-submit once
      if (remaining <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true
        clearInterval(interval)
        toast.warning("Time's up! Submitting answer automatically.")
        handleAutoSubmitRef.current()
      }
    }, 500)

    return () => clearInterval(interval)
  }, [runnerState])

  // Warn before leaving during active answering
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (runnerState === "answering" && answerText.trim().length > 0) {
        e.preventDefault()
        e.returnValue = ""
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [runnerState, answerText])

  // Complete session evaluation trigger
  const triggerFinish = useCallback(async () => {
    setRunnerState("finishing")
    const res = await finishSession(sessionId)
    if (res.error) {
      toast.error(res.message)
      setRunnerState("finish_failed")
      return
    }

    toast.success("Session completed and evaluated!")
    router.replace(`/app/practice/${sessionId}/report`)
  }, [sessionId, router])

  // Auto-trigger finish when reaching finishing state
  useEffect(() => {
    if (runnerState === "finishing") {
      triggerFinish()
    }
  }, [runnerState, triggerFinish])

  // Auto-submit on timer expiration
  const handleAutoSubmit = useCallback(async () => {
    if (!question) return
    setRunnerState("submitting")

    const res = await submitAnswer({
      sessionId,
      attemptId: question.attemptId,
      answerText,
    })

    if (res.error) {
      toast.error(res.message)
      setRunnerState("answering")
      return
    }

    if (res.hasNext) {
      loadQuestion()
    } else {
      setRunnerState("finishing")
    }
  }, [question, sessionId, answerText, loadQuestion])

  useEffect(() => {
    handleAutoSubmitRef.current = handleAutoSubmit
  }, [handleAutoSubmit])

  // Manual submit by user
  const handleManualSubmit = async () => {
    if (!question || runnerState !== "answering") return

    setRunnerState("submitting")
    const res = await submitAnswer({
      sessionId,
      attemptId: question.attemptId,
      answerText,
    })

    if (res.error) {
      toast.error(res.message)
      // Keep typed text intact on error
      setRunnerState("answering")
      return
    }

    if (res.hasNext) {
      loadQuestion()
    } else {
      setRunnerState("finishing")
    }
  }

  // Abandon session handler
  const handleQuitSession = async () => {
    startTransition(async () => {
      const res = await abandonPracticeSession(sessionId)
      if (res.error) {
        toast.error(res.message)
        return
      }

      toast.info("Practice session abandoned")
      router.push("/app/practice")
    })
  }

  // Evaluation in progress view
  if (runnerState === "finishing") {
    return (
      <div className="container max-w-2xl my-16 text-center space-y-6">
        <div className="mx-auto size-16 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
          <SparklesIcon className="size-8 animate-spin" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold tracking-tight">
            Evaluating your answers...
          </h2>
          <p className="text-muted-foreground text-sm max-w-md mx-auto">
            Our multi-layer evaluation engine is running keyword coverage, semantic embedding similarity, and technical rubric scoring on your responses.
          </p>
        </div>
        <div className="flex justify-center items-center gap-2 text-xs text-muted-foreground pt-4">
          <Loader2Icon className="size-4 animate-spin text-primary" />
          <span>Please keep this window open; this may take 10-20 seconds.</span>
        </div>
      </div>
    )
  }

  // Evaluation failed retry view
  if (runnerState === "finish_failed") {
    return (
      <div className="container max-w-lg my-16 text-center space-y-6">
        <div className="mx-auto size-14 rounded-full bg-destructive/10 flex items-center justify-center text-destructive">
          <AlertTriangleIcon className="size-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold">Evaluation paused</h2>
          <p className="text-muted-foreground text-sm">
            We encountered a temporary network or rate limit error while evaluating your answers. All your answers are saved safely.
          </p>
        </div>
        <div className="flex justify-center gap-4">
          <Button onClick={triggerFinish} size="lg" className="cursor-pointer">
            <RefreshCwIcon className="mr-2 size-4" />
            Retry Evaluation
          </Button>
          <Button
            variant="outline"
            onClick={() => router.push(`/app/practice/${sessionId}/report`)}
            className="cursor-pointer"
          >
            Go to Report
          </Button>
        </div>
      </div>
    )
  }

  // Initial loading state
  if (runnerState === "loading" && !question) {
    return (
      <div className="container max-w-3xl my-16 flex flex-col items-center justify-center space-y-4">
        <Loader2Icon className="size-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading question...</p>
      </div>
    )
  }

  if (!question) {
    return null
  }

  const mins = Math.floor(secondsLeft / 60)
  const secs = secondsLeft % 60
  const timeFormatted = `${mins}:${secs < 10 ? "0" : ""}${secs}`
  const isUrgent = secondsLeft <= 10
  const progressPercent = Math.round(((question.orderIndex + 1) / question.total) * 100)

  return (
    <div className="container max-w-3xl my-6 space-y-6">
      {/* Screen-reader aria milestone announcement */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Top Header & Session Controls */}
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight">
              Question {question.orderIndex + 1} of {question.total}
            </span>
            <Badge variant="outline" className="text-xs font-mono uppercase">
              {question.domain}
            </Badge>
            <Badge variant="secondary" className="text-xs capitalize">
              {question.difficulty}
            </Badge>
          </div>
          {question.subtopic && (
            <p className="text-xs text-muted-foreground font-medium">
              Topic: {question.subtopic}
            </p>
          )}
        </div>

        {/* Countdown Timer & Quit Dialog */}
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-sm font-bold transition-colors ${
              isUrgent
                ? "border-rose-500 bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 animate-pulse"
                : "border-border bg-card text-foreground"
            }`}
          >
            <ClockIcon className="size-4" />
            <span>{timeFormatted}</span>
          </div>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-destructive cursor-pointer"
              >
                <LogOutIcon className="size-4 mr-1" />
                <span className="max-sm:hidden">Quit</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Abandon practice session?</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to quit? This session will be marked as abandoned and will not be scored.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="cursor-pointer">Continue Practice</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleQuitSession}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
                >
                  Yes, Abandon Session
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* Progress Bar */}
      <Progress value={progressPercent} className="h-1.5" />

      {/* Question Card */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-4">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
            Prompt
          </div>
          <MarkdownRenderer className="text-base md:text-lg leading-relaxed font-medium">
            {question.questionText}
          </MarkdownRenderer>
        </CardHeader>

        <CardContent className="space-y-3 pt-0">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <label htmlFor="answer-input" className="font-medium">
              Your Answer
            </label>
            <span
              className={
                answerText.length > MAX_ANSWER_CHARS - 100
                  ? "text-rose-500 font-semibold"
                  : ""
              }
            >
              {answerText.length} / {MAX_ANSWER_CHARS}
            </span>
          </div>

          <Textarea
            id="answer-input"
            value={answerText}
            onChange={e => setAnswerText(e.target.value.slice(0, MAX_ANSWER_CHARS))}
            placeholder="Type your explanation clearly. Include key concepts, mechanisms, and trade-offs..."
            disabled={runnerState === "submitting"}
            rows={8}
            className="text-base font-normal resize-y leading-relaxed focus-visible:ring-primary"
          />
        </CardContent>

        <CardFooter className="flex justify-between items-center pt-2 border-t">
          <div className="text-xs text-muted-foreground">
            {question.orderIndex + 1 === question.total
              ? "Final question"
              : "Next question unlocks immediately on submit"}
          </div>

          <Button
            onClick={handleManualSubmit}
            disabled={runnerState === "submitting" || isPending}
            size="lg"
            className="cursor-pointer font-semibold min-w-36"
          >
            <LoadingSwap isLoading={runnerState === "submitting"}>
              <div className="flex items-center gap-2">
                <span>
                  {question.orderIndex + 1 === question.total
                    ? "Finish Session"
                    : "Submit & Next"}
                </span>
                <SendIcon className="size-4" />
              </div>
            </LoadingSwap>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
