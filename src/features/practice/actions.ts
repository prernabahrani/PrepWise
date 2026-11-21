"use server"

import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"
import { RATE_LIMIT_MESSAGE } from "@/lib/errorToast"
import { env } from "@/data/env/server"
import arcjet, { tokenBucket, request } from "@arcjet/next"
import {
  abandonSession as dbAbandonSession,
  completeSession as dbCompleteSession,
  countAvailableQuestions,
  createSessionWithAttempts,
  getQuestionsPool,
  getSessionWithAttempts,
  markAttemptPresented,
  QuestionFilters,
  saveAttemptEvaluation,
  submitAttempt,
} from "./db"
import { practiceSessionSetupSchema, submitAttemptSchema } from "./schemas"
import { selectQuestionsForSession } from "./questionSelection"
import { userOwnsSession } from "./permissions"
import { evaluateAnswer } from "@/services/ai/evaluation/evaluate"
import { SUBMIT_GRACE_SECONDS } from "@/services/ai/evaluation/config"

// Standard Arcjet rate limiter for session management actions
const ajStandard = arcjet({
  characteristics: ["userId"],
  key: env.ARCJET_KEY,
  rules: [
    tokenBucket({
      capacity: 30,
      refillRate: 15,
      interval: "1h",
      mode: "LIVE",
    }),
  ],
})

// Stricter Arcjet rate limiter for AI-intensive evaluation actions
const ajAiEvaluation = arcjet({
  characteristics: ["userId"],
  key: env.ARCJET_KEY,
  rules: [
    tokenBucket({
      capacity: 10,
      refillRate: 5,
      interval: "1h",
      mode: "LIVE",
    }),
  ],
})

/**
 * Creates a new practice session with randomized bank questions.
 */
export async function createPracticeSession(
  rawInput: unknown
): Promise<{ error: true; message: string } | { error: false; sessionId: string }> {
  const { userId } = await getCurrentUser()
  if (userId == null) {
    return { error: true, message: "You don't have permission to do this" }
  }

  const parsed = practiceSessionSetupSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { error: true, message: "Invalid session configuration" }
  }

  const decision = await ajStandard.protect(await request(), {
    userId,
    requested: 1,
  })
  if (decision.isDenied()) {
    return { error: true, message: RATE_LIMIT_MESSAGE }
  }

  const { domains, difficulty, questionCount, secondsPerQuestion } = parsed.data

  const pool = await getQuestionsPool({
    domains: domains === "mixed" ? undefined : domains,
    difficulty: difficulty === "mixed" ? undefined : difficulty,
  })

  const selection = selectQuestionsForSession(pool, questionCount)
  if (!selection.success) {
    return { error: true, message: selection.error }
  }

  const { session } = await createSessionWithAttempts({
    userId,
    domains: domains === "mixed" ? [] : domains,
    difficulty: difficulty === "mixed" ? null : difficulty,
    questionCount,
    secondsPerQuestion,
    questionIds: selection.questions.map(q => q.id),
  })

  return { error: false, sessionId: session.id }
}

/**
 * Returns the current active question for the session, stamping presentedAt if first access.
 * Strictly hides modelAnswer, keywords, and scores for unsubmitted attempts.
 */
export async function getCurrentQuestion(sessionId: string): Promise<
  | { error: true; message: string }
  | {
      error: false
      isCompleted: boolean
      attempt?: {
        attemptId: string
        questionText: string
        domain: string
        difficulty: string
        subtopic: string
        orderIndex: number
        total: number
        secondsRemaining: number
      }
    }
> {
  const { userId } = await getCurrentUser()
  if (userId == null) {
    return { error: true, message: "You don't have permission to do this" }
  }

  const session = await getSessionWithAttempts(sessionId, userId)
  if (!session || !userOwnsSession(session.userId, userId)) {
    return { error: true, message: "Session not found" }
  }

  if (session.status !== "in_progress") {
    return { error: false, isCompleted: true }
  }

  // Find first unsubmitted attempt
  const currentAttempt = session.attempts.find(a => a.submittedAt == null)
  if (!currentAttempt) {
    return { error: false, isCompleted: true }
  }

  const now = new Date()
  let presentedAt = currentAttempt.presentedAt

  if (presentedAt == null) {
    await markAttemptPresented(currentAttempt.id, now)
    presentedAt = now
  }

  const elapsedSeconds = Math.max(
    0,
    Math.floor((now.getTime() - presentedAt.getTime()) / 1000)
  )
  const secondsRemaining = Math.max(0, session.secondsPerQuestion - elapsedSeconds)

  return {
    error: false,
    isCompleted: false,
    attempt: {
      attemptId: currentAttempt.id,
      questionText: currentAttempt.bankQuestion.text,
      domain: currentAttempt.bankQuestion.domain,
      difficulty: currentAttempt.bankQuestion.difficulty,
      subtopic: currentAttempt.bankQuestion.subtopic,
      orderIndex: currentAttempt.orderIndex,
      total: session.questionCount,
      secondsRemaining,
    },
  }
}

/**
 * Submits an answer for the current attempt. Calculates elapsed time and timeout server-side.
 * Does not make AI calls.
 */
export async function submitAnswer(
  rawInput: unknown
): Promise<{ error: true; message: string } | { error: false; hasNext: boolean }> {
  const { userId } = await getCurrentUser()
  if (userId == null) {
    return { error: true, message: "You don't have permission to do this" }
  }

  const parsed = submitAttemptSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { error: true, message: "Invalid submission data" }
  }

  const { sessionId, attemptId, answerText } = parsed.data

  const session = await getSessionWithAttempts(sessionId, userId)
  if (!session || !userOwnsSession(session.userId, userId)) {
    return { error: true, message: "Session not found" }
  }

  const attempt = session.attempts.find(a => a.id === attemptId)
  if (!attempt) {
    return { error: true, message: "Attempt not found in session" }
  }

  // Idempotency: if already submitted, return existing hasNext result
  if (attempt.submittedAt != null) {
    const hasNext = attempt.orderIndex + 1 < session.questionCount
    return { error: false, hasNext }
  }

  const now = new Date()
  const presentedAt = attempt.presentedAt ?? now
  const elapsedSeconds = Math.max(
    0,
    Math.floor((now.getTime() - presentedAt.getTime()) / 1000)
  )

  const isTimedOut = elapsedSeconds > session.secondsPerQuestion + SUBMIT_GRACE_SECONDS
  const timeTakenSeconds = Math.min(elapsedSeconds, session.secondsPerQuestion)

  await submitAttempt({
    attemptId,
    answerText: answerText.trim(),
    timeTakenSeconds,
    timedOut: isTimedOut,
    submittedAt: now,
  })

  const hasNext = attempt.orderIndex + 1 < session.questionCount
  return { error: false, hasNext }
}

/**
 * Concurrency limiter (max 3 workers) for parallel evaluation.
 */
async function runWithConcurrencyLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let currentIndex = 0

  async function worker() {
    while (currentIndex < items.length) {
      const index = currentIndex++
      results[index] = await fn(items[index])
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker())
  await Promise.all(workers)
  return results
}

/**
 * Completes a session: auto-submits any unsubmitted attempts as timedOut/empty,
 * evaluates all unevaluated attempts with max concurrency 3, calculates overallScore,
 * and marks the session completed.
 */
export async function finishSession(
  sessionId: string
): Promise<{ error: true; message: string } | { error: false; overallScore: number | null }> {
  const { userId } = await getCurrentUser()
  if (userId == null) {
    return { error: true, message: "You don't have permission to do this" }
  }

  const decision = await ajAiEvaluation.protect(await request(), {
    userId,
    requested: 1,
  })
  if (decision.isDenied()) {
    return { error: true, message: RATE_LIMIT_MESSAGE }
  }

  const session = await getSessionWithAttempts(sessionId, userId)
  if (!session || !userOwnsSession(session.userId, userId)) {
    return { error: true, message: "Session not found" }
  }

  const now = new Date()

  // Auto-submit any unsubmitted attempts as empty / timed out
  for (const attempt of session.attempts) {
    if (attempt.submittedAt == null) {
      await submitAttempt({
        attemptId: attempt.id,
        answerText: "",
        timeTakenSeconds: session.secondsPerQuestion,
        timedOut: true,
        submittedAt: now,
      })
      attempt.submittedAt = now
      attempt.answerText = ""
      attempt.timedOut = true
    }
  }

  // Filter attempts needing evaluation (pending or failed)
  const pendingAttempts = session.attempts.filter(a => a.evaluationStatus !== "evaluated")

  await runWithConcurrencyLimit(pendingAttempts, 3, async attempt => {
    try {
      const evalResult = await evaluateAnswer({
        question: attempt.bankQuestion.text,
        modelAnswer: attempt.bankQuestion.modelAnswer,
        keywords: attempt.bankQuestion.keywords,
        answerText: attempt.answerText,
        timedOut: attempt.timedOut,
      })

      let formattedFeedback = evalResult.feedback
      if (evalResult.gaps.length > 0 || evalResult.improvements.length > 0) {
        const sections: string[] = []
        if (evalResult.feedback) sections.push(evalResult.feedback)
        if (evalResult.gaps.length > 0) {
          sections.push(`### Missing / Gaps\n- ${evalResult.gaps.join("\n- ")}`)
        }
        if (evalResult.improvements.length > 0) {
          sections.push(`### Suggestions for Improvement\n- ${evalResult.improvements.join("\n- ")}`)
        }
        formattedFeedback = sections.join("\n\n")
      }

      const dbStatus: "evaluated" | "failed" =
        evalResult.status === "evaluated" || evalResult.status === "partial"
          ? "evaluated"
          : "failed"

      await saveAttemptEvaluation({
        attemptId: attempt.id,
        keywordScore: evalResult.keyword,
        semanticScore: evalResult.semantic,
        llmScore: evalResult.llm,
        finalScore: evalResult.finalScore,
        matchedKeywords: evalResult.matched,
        missedKeywords: evalResult.missed,
        feedback: formattedFeedback,
        evaluationStatus: dbStatus,
      })

      attempt.finalScore = evalResult.finalScore
      attempt.evaluationStatus = dbStatus
    } catch {
      await saveAttemptEvaluation({
        attemptId: attempt.id,
        keywordScore: 0,
        semanticScore: null,
        llmScore: null,
        finalScore: 0,
        matchedKeywords: [],
        missedKeywords: attempt.bankQuestion.keywords,
        feedback: "Evaluation failed to complete.",
        evaluationStatus: "failed",
      })
      attempt.finalScore = 0
      attempt.evaluationStatus = "failed"
    }
  })

  // Calculate overall score (mean of final scores across all attempts)
  const scoredAttempts = session.attempts.map(a => a.finalScore ?? 0)
  const sum = scoredAttempts.reduce((acc, s) => acc + s, 0)
  const mean = scoredAttempts.length > 0 ? Number((sum / scoredAttempts.length).toFixed(1)) : 0
  const overallScore = Math.min(10, Math.max(0, mean))

  await dbCompleteSession(sessionId, overallScore)

  return { error: false, overallScore }
}

/**
 * Retries failed attempt evaluations for a session.
 */
export async function retryFailedEvaluations(
  sessionId: string
): Promise<{ error: true; message: string } | { error: false }> {
  const { userId } = await getCurrentUser()
  if (userId == null) {
    return { error: true, message: "You don't have permission to do this" }
  }

  const session = await getSessionWithAttempts(sessionId, userId)
  if (!session || !userOwnsSession(session.userId, userId)) {
    return { error: true, message: "Session not found" }
  }

  const failedAttempts = session.attempts.filter(a => a.evaluationStatus === "failed")
  if (failedAttempts.length === 0) {
    return { error: false }
  }

  await runWithConcurrencyLimit(failedAttempts, 3, async attempt => {
    try {
      const evalResult = await evaluateAnswer({
        question: attempt.bankQuestion.text,
        modelAnswer: attempt.bankQuestion.modelAnswer,
        keywords: attempt.bankQuestion.keywords,
        answerText: attempt.answerText,
        timedOut: attempt.timedOut,
      })

      const dbStatus: "evaluated" | "failed" =
        evalResult.status === "evaluated" || evalResult.status === "partial"
          ? "evaluated"
          : "failed"

      await saveAttemptEvaluation({
        attemptId: attempt.id,
        keywordScore: evalResult.keyword,
        semanticScore: evalResult.semantic,
        llmScore: evalResult.llm,
        finalScore: evalResult.finalScore,
        matchedKeywords: evalResult.matched,
        missedKeywords: evalResult.missed,
        feedback: evalResult.feedback,
        evaluationStatus: dbStatus,
      })
      attempt.finalScore = evalResult.finalScore
      attempt.evaluationStatus = dbStatus
    } catch {
      // Keep as failed
    }
  })

  // Recalculate overall score
  const scoredAttempts = session.attempts.map(a => a.finalScore ?? 0)
  const sum = scoredAttempts.reduce((acc, s) => acc + s, 0)
  const mean = scoredAttempts.length > 0 ? Number((sum / scoredAttempts.length).toFixed(1)) : 0
  await dbCompleteSession(sessionId, mean)

  return { error: false }
}

/**
 * Abandons an in-progress session.
 */
export async function abandonPracticeSession(
  sessionId: string
): Promise<{ error: true; message: string } | { error: false }> {
  const { userId } = await getCurrentUser()
  if (userId == null) {
    return { error: true, message: "You don't have permission to do this" }
  }

  const session = await getSessionWithAttempts(sessionId, userId)
  if (!session || !userOwnsSession(session.userId, userId)) {
    return { error: true, message: "Session not found" }
  }

  await dbAbandonSession(sessionId)

  return { error: false }
}

/**
 * Returns available active questions count matching the provided filters.
 */
export async function getAvailableQuestionCount(
  filters: QuestionFilters
): Promise<number> {
  return countAvailableQuestions(filters)
}
