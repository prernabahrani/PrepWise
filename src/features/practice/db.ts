import { db } from "@/drizzle/db"
import {
  PracticeSessionTable,
  QuestionBankDomain,
  QuestionBankItemTable,
  QuestionDifficulty,
  SessionAttemptTable,
} from "@/drizzle/schema"
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm"
import { cacheTag } from "next/dist/server/use-cache/cache-tag"
import {
  getPracticeSessionIdTag,
  getPracticeSessionUserTag,
  revalidatePracticeSessionCache,
  revalidateSessionAttemptCache,
} from "./dbCache"

function safeCacheTag(tag: string) {
  try {
    cacheTag(tag)
  } catch {
    // Safely no-op outside Next.js runtime (e.g. standalone scripts)
  }
}

export interface CreateSessionParams {
  userId: string
  domains: QuestionBankDomain[] // empty = mixed
  difficulty: QuestionDifficulty | null // null = mixed
  questionCount: number
  secondsPerQuestion: number
  questionIds: string[]
}

/**
 * Creates a practice session and all associated attempt rows atomically in a single transaction.
 */
export async function createSessionWithAttempts(params: CreateSessionParams) {
  return await db.transaction(async tx => {
    const [session] = await tx
      .insert(PracticeSessionTable)
      .values({
        userId: params.userId,
        domains: params.domains,
        difficulty: params.difficulty,
        questionCount: params.questionCount,
        secondsPerQuestion: params.secondsPerQuestion,
        status: "in_progress",
        startedAt: new Date(),
      })
      .returning()

    const attemptValues = params.questionIds.map((bankQuestionId, index) => ({
      sessionId: session.id,
      bankQuestionId,
      orderIndex: index,
      presentedAt: null,
      submittedAt: null,
      timedOut: false,
      evaluationStatus: "pending" as const,
    }))

    const attempts = await tx
      .insert(SessionAttemptTable)
      .values(attemptValues)
      .returning()

    revalidatePracticeSessionCache({ id: session.id, userId: params.userId })

    return { session, attempts }
  })
}

/**
 * Idempotently marks an attempt as presented by recording presentedAt if not already set.
 */
export async function markAttemptPresented(attemptId: string, presentedAt: Date = new Date()) {
  const [updated] = await db
    .update(SessionAttemptTable)
    .set({
      presentedAt,
      updatedAt: new Date(),
    })
    .where(and(eq(SessionAttemptTable.id, attemptId), isNull(SessionAttemptTable.presentedAt)))
    .returning()

  return updated ?? null
}

export interface SubmitAttemptData {
  attemptId: string
  answerText: string
  timeTakenSeconds: number
  timedOut: boolean
  submittedAt?: Date
}

/**
 * Submits an answer for an attempt idempotently; if already submitted, returns the existing record.
 */
export async function submitAttempt(data: SubmitAttemptData) {
  const submittedAt = data.submittedAt ?? new Date()

  const [attempt] = await db
    .update(SessionAttemptTable)
    .set({
      answerText: data.answerText,
      timeTakenSeconds: data.timeTakenSeconds,
      timedOut: data.timedOut,
      submittedAt,
      updatedAt: new Date(),
    })
    .where(and(eq(SessionAttemptTable.id, data.attemptId), isNull(SessionAttemptTable.submittedAt)))
    .returning()

  if (attempt) {
    const session = await db.query.PracticeSessionTable.findFirst({
      where: eq(PracticeSessionTable.id, attempt.sessionId),
      columns: { id: true, userId: true },
    })
    if (session) {
      revalidateSessionAttemptCache({
        id: attempt.id,
        sessionId: session.id,
        userId: session.userId,
      })
    }
    return attempt
  }

  // Already submitted; fetch existing
  return db.query.SessionAttemptTable.findFirst({
    where: eq(SessionAttemptTable.id, data.attemptId),
  })
}

export interface SaveAttemptEvaluationData {
  attemptId: string
  keywordScore: number | null
  semanticScore: number | null
  llmScore: number | null
  finalScore: number | null
  matchedKeywords: string[]
  missedKeywords: string[]
  feedback: string | null
  evaluationStatus: "evaluated" | "failed"
}

export async function saveAttemptEvaluation(data: SaveAttemptEvaluationData) {
  const [updated] = await db
    .update(SessionAttemptTable)
    .set({
      keywordScore: data.keywordScore,
      semanticScore: data.semanticScore,
      llmScore: data.llmScore,
      finalScore: data.finalScore,
      matchedKeywords: data.matchedKeywords,
      missedKeywords: data.missedKeywords,
      feedback: data.feedback,
      evaluationStatus: data.evaluationStatus,
      updatedAt: new Date(),
    })
    .where(eq(SessionAttemptTable.id, data.attemptId))
    .returning()

  if (updated) {
    const session = await db.query.PracticeSessionTable.findFirst({
      where: eq(PracticeSessionTable.id, updated.sessionId),
      columns: { id: true, userId: true },
    })
    if (session) {
      revalidateSessionAttemptCache({
        id: updated.id,
        sessionId: session.id,
        userId: session.userId,
      })
    }
  }

  return updated
}

export async function completeSession(sessionId: string, overallScore: number | null) {
  const [completed] = await db
    .update(PracticeSessionTable)
    .set({
      status: "completed",
      completedAt: new Date(),
      overallScore,
      updatedAt: new Date(),
    })
    .where(eq(PracticeSessionTable.id, sessionId))
    .returning()

  if (completed) {
    revalidatePracticeSessionCache({ id: completed.id, userId: completed.userId })
  }

  return completed
}

export async function abandonSession(sessionId: string) {
  const [abandoned] = await db
    .update(PracticeSessionTable)
    .set({
      status: "abandoned",
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(PracticeSessionTable.id, sessionId))
    .returning()

  if (abandoned) {
    revalidatePracticeSessionCache({ id: abandoned.id, userId: abandoned.userId })
  }

  return abandoned
}

/**
 * Gets a session and its attempts with ownership check.
 */
export async function getSessionWithAttempts(sessionId: string, userId: string) {
  "use cache"
  safeCacheTag(getPracticeSessionIdTag(sessionId))

  const session = await db.query.PracticeSessionTable.findFirst({
    where: and(eq(PracticeSessionTable.id, sessionId), eq(PracticeSessionTable.userId, userId)),
    with: {
      attempts: {
        orderBy: [asc(SessionAttemptTable.orderIndex)],
        with: {
          bankQuestion: true,
        },
      },
    },
  })

  return session ?? null
}

/**
 * Fetches all sessions for a user, lazily abandoning stale in_progress sessions.
 * Stale criterion: now > startedAt + (questionCount * secondsPerQuestion) + 30 min grace period.
 */
export async function getSessionsForUser(userId: string) {
  "use cache"
  safeCacheTag(getPracticeSessionUserTag(userId))

  // Find and abandon stale in_progress sessions
  const inProgress = await db.query.PracticeSessionTable.findMany({
    where: and(eq(PracticeSessionTable.userId, userId), eq(PracticeSessionTable.status, "in_progress")),
  })

  const now = Date.now()
  const staleIds: string[] = []

  for (const s of inProgress) {
    const allocatedMs = s.questionCount * s.secondsPerQuestion * 1000
    const staleThresholdMs = 30 * 60 * 1000 // 30 minutes
    const expiryTime = s.startedAt.getTime() + allocatedMs + staleThresholdMs

    if (now > expiryTime) {
      staleIds.push(s.id)
    }
  }

  if (staleIds.length > 0) {
    await db
      .update(PracticeSessionTable)
      .set({
        status: "abandoned",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(inArray(PracticeSessionTable.id, staleIds))

    for (const sid of staleIds) {
      revalidatePracticeSessionCache({ id: sid, userId })
    }
  }

  return db.query.PracticeSessionTable.findMany({
    where: eq(PracticeSessionTable.userId, userId),
    orderBy: [desc(PracticeSessionTable.startedAt)],
    with: {
      attempts: {
        orderBy: [asc(SessionAttemptTable.orderIndex)],
        columns: {
          id: true,
          orderIndex: true,
          finalScore: true,
          evaluationStatus: true,
        },
      },
    },
  })
}

export interface QuestionFilters {
  domains?: QuestionBankDomain[] | "mixed"
  difficulty?: QuestionDifficulty | "mixed"
}

/**
 * Counts available active questions in question_bank_items matching the filters.
 */
export async function countAvailableQuestions(filters: QuestionFilters) {
  const conditions = [eq(QuestionBankItemTable.isActive, true)]

  if (filters.domains && filters.domains !== "mixed" && filters.domains.length > 0) {
    conditions.push(inArray(QuestionBankItemTable.domain, filters.domains))
  }

  if (filters.difficulty && filters.difficulty !== "mixed") {
    conditions.push(eq(QuestionBankItemTable.difficulty, filters.difficulty))
  }

  const [res] = await db
    .select({ count: count() })
    .from(QuestionBankItemTable)
    .where(and(...conditions))

  return res?.count ?? 0
}

/**
 * Queries active candidate questions from the bank matching the filters.
 */
export async function getQuestionsPool(filters: QuestionFilters) {
  const conditions = [eq(QuestionBankItemTable.isActive, true)]

  if (filters.domains && filters.domains !== "mixed" && filters.domains.length > 0) {
    conditions.push(inArray(QuestionBankItemTable.domain, filters.domains))
  }

  if (filters.difficulty && filters.difficulty !== "mixed") {
    conditions.push(eq(QuestionBankItemTable.difficulty, filters.difficulty))
  }

  return db.query.QuestionBankItemTable.findMany({
    where: and(...conditions),
  })
}
