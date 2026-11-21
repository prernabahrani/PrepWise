import { db } from "@/drizzle/db"
import {
  InterviewTable,
  JobInfoTable,
  PracticeSessionTable,
  QuestionBankDomain,
  questionBankDomains,
  QuestionBankItemTable,
  QuestionDifficulty,
  questionDifficulties,
  QuestionTable,
  SessionAttemptTable,
} from "@/drizzle/schema"
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  ne,
  sql,
} from "drizzle-orm"
import { cacheTag } from "next/dist/server/use-cache/cache-tag"
import { getAnalyticsUserTag } from "./dbCache"
import { getGlobalTag } from "@/lib/dataCache"
import { AnalyticsFilters } from "./schemas"
import {
  ACCURACY_THRESHOLD,
  BENCHMARK_MIN_USERS,
  MIN_ATTEMPTS_FOR_WEAK_AREA,
  READINESS_COVERAGE_MIN_ATTEMPTS,
  READINESS_RECENT_SESSIONS,
  READINESS_WEIGHT_COVERAGE,
  READINESS_WEIGHT_SCORE,
  RECENT_SESSIONS_LIMIT,
  TOP_MISSED_KEYWORDS,
} from "./constants"

function safeCacheTag(tag: string) {
  try {
    cacheTag(tag)
  } catch {
    // Safely no-op outside Next.js request context (e.g. scripts/tests)
  }
}

function getStartDate(range: "7d" | "30d" | "all"): Date | null {
  if (range === "7d") return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  if (range === "30d") return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  return null
}

// ---------------------------------------------------------------------------
// 1. getKpis
// ---------------------------------------------------------------------------
export interface KpiResults {
  sessionsCompleted: number
  questionsAnswered: number
  avgScore: number | null
  avgResponseSeconds: number | null
  avgTimeLimitSeconds: number | null
  accuracyRate: number | null
  readiness: {
    value: number | null
    recentAvg: number | null
    coverage: number
    domainsCovered: number
  } | null
}

/**
 * Computes high-level KPI metrics across practice sessions and legacy questions.
 */
export async function getKpis(
  userId: string,
  filters: AnalyticsFilters
): Promise<KpiResults> {
  "use cache"
  safeCacheTag(getAnalyticsUserTag(userId))

  const startDate = getStartDate(filters.range)

  // 1. Completed sessions count
  const sessionConditions = [
    eq(PracticeSessionTable.userId, userId),
    eq(PracticeSessionTable.status, "completed"),
  ]
  if (startDate) {
    sessionConditions.push(gte(PracticeSessionTable.completedAt, startDate))
  }
  if (filters.domain) {
    sessionConditions.push(
      sql`${filters.domain} = ANY(${PracticeSessionTable.domains})`
    )
  }

  const [sessionCountRes] = await db
    .select({ count: count() })
    .from(PracticeSessionTable)
    .where(and(...sessionConditions))
  const sessionsCompleted = sessionCountRes?.count ?? 0

  // 2. Practice attempts aggregation
  const attemptConditions = [
    eq(PracticeSessionTable.userId, userId),
    eq(PracticeSessionTable.status, "completed"),
    isNotNull(SessionAttemptTable.finalScore),
  ]
  if (startDate) {
    attemptConditions.push(gte(PracticeSessionTable.completedAt, startDate))
  }
  if (filters.domain) {
    attemptConditions.push(eq(QuestionBankItemTable.domain, filters.domain))
  }

  const [practiceAgg] = await db
    .select({
      totalAttempts: count(),
      sumScore: sql<number>`COALESCE(SUM(${SessionAttemptTable.finalScore}), 0)`,
      accurateCount: sql<number>`COUNT(*) FILTER (WHERE ${SessionAttemptTable.finalScore} >= ${ACCURACY_THRESHOLD})`,
      answeredCount: sql<number>`COUNT(*) FILTER (WHERE ${SessionAttemptTable.answerText} IS NOT NULL AND TRIM(${SessionAttemptTable.answerText}) != '' AND NOT ${SessionAttemptTable.timedOut})`,
      avgResponseSeconds: sql<number | null>`AVG(${SessionAttemptTable.timeTakenSeconds}) FILTER (WHERE NOT ${SessionAttemptTable.timedOut} AND ${SessionAttemptTable.timeTakenSeconds} IS NOT NULL)`,
      avgTimeLimitSeconds: sql<number | null>`AVG(${PracticeSessionTable.secondsPerQuestion}) FILTER (WHERE NOT ${SessionAttemptTable.timedOut} AND ${SessionAttemptTable.timeTakenSeconds} IS NOT NULL)`,
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(and(...attemptConditions))

  // 3. Legacy questions aggregation (only when no domain filter is active)
  let legacyTotal = 0
  let legacySumScore = 0
  let legacyAccurateCount = 0
  let legacyAnsweredCount = 0

  if (!filters.domain) {
    const legacyConditions = [
      eq(JobInfoTable.userId, userId),
      isNotNull(QuestionTable.score),
    ]
    if (startDate) {
      legacyConditions.push(gte(QuestionTable.updatedAt, startDate))
    }

    const [legacyAgg] = await db
      .select({
        total: count(),
        sumScore: sql<number>`COALESCE(SUM(${QuestionTable.score}), 0)`,
        accurateCount: sql<number>`COUNT(*) FILTER (WHERE ${QuestionTable.score} >= ${ACCURACY_THRESHOLD})`,
        answeredCount: sql<number>`COUNT(*) FILTER (WHERE ${QuestionTable.answer} IS NOT NULL AND TRIM(${QuestionTable.answer}) != '')`,
      })
      .from(QuestionTable)
      .innerJoin(JobInfoTable, eq(QuestionTable.jobInfoId, JobInfoTable.id))
      .where(and(...legacyConditions))

    legacyTotal = legacyAgg?.total ?? 0
    legacySumScore = Number(legacyAgg?.sumScore ?? 0)
    legacyAccurateCount = Number(legacyAgg?.accurateCount ?? 0)
    legacyAnsweredCount = Number(legacyAgg?.answeredCount ?? 0)
  }

  const practiceAttempts = practiceAgg?.totalAttempts ?? 0
  const practiceSum = Number(practiceAgg?.sumScore ?? 0)
  const practiceAccurate = Number(practiceAgg?.accurateCount ?? 0)
  const practiceAnswered = Number(practiceAgg?.answeredCount ?? 0)

  const combinedAttempts = practiceAttempts + legacyTotal
  const avgScore =
    combinedAttempts > 0
      ? Number(((practiceSum + legacySumScore) / combinedAttempts).toFixed(1))
      : null
  const accuracyRate =
    combinedAttempts > 0
      ? Number(
          (
            (practiceAccurate + legacyAccurateCount) /
            combinedAttempts
          ).toFixed(2)
        )
      : null
  const questionsAnswered = practiceAnswered + legacyAnsweredCount

  // 4. Readiness calculation (lifetime/recent, not restricted by date range filter)
  // Fetch attempts from user's last READINESS_RECENT_SESSIONS completed sessions
  const recentSessions = await db
    .select({ id: PracticeSessionTable.id })
    .from(PracticeSessionTable)
    .where(
      and(
        eq(PracticeSessionTable.userId, userId),
        eq(PracticeSessionTable.status, "completed")
      )
    )
    .orderBy(desc(PracticeSessionTable.completedAt))
    .limit(READINESS_RECENT_SESSIONS)

  let readiness: KpiResults["readiness"] = null

  if (recentSessions.length > 0) {
    const recentSessionIds = recentSessions.map(s => s.id)

    const [recentAgg] = await db
      .select({
        recentAvg: sql<number | null>`AVG(${SessionAttemptTable.finalScore})`,
      })
      .from(SessionAttemptTable)
      .where(
        and(
          inArray(SessionAttemptTable.sessionId, recentSessionIds),
          isNotNull(SessionAttemptTable.finalScore)
        )
      )

    // Domain coverage across all lifetime completed sessions
    const domainCounts = await db
      .select({
        domain: QuestionBankItemTable.domain,
        attemptCount: count(),
      })
      .from(SessionAttemptTable)
      .innerJoin(
        PracticeSessionTable,
        eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
      )
      .innerJoin(
        QuestionBankItemTable,
        eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
      )
      .where(
        and(
          eq(PracticeSessionTable.userId, userId),
          eq(PracticeSessionTable.status, "completed"),
          isNotNull(SessionAttemptTable.finalScore)
        )
      )
      .groupBy(QuestionBankItemTable.domain)

    const domainsCovered = domainCounts.filter(
      d => d.attemptCount >= READINESS_COVERAGE_MIN_ATTEMPTS
    ).length
    const coverage = Number((domainsCovered / 7).toFixed(2))

    const recentAvg =
      recentAgg?.recentAvg != null
        ? Number(Number(recentAgg.recentAvg).toFixed(1))
        : null

    if (recentAvg != null) {
      const readinessVal = Math.round(
        100 *
          (READINESS_WEIGHT_SCORE * (recentAvg / 10) +
            READINESS_WEIGHT_COVERAGE * coverage)
      )
      readiness = {
        value: Math.min(100, Math.max(0, readinessVal)),
        recentAvg,
        coverage,
        domainsCovered,
      }
    }
  }

  return {
    sessionsCompleted,
    questionsAnswered,
    avgScore,
    avgResponseSeconds:
      practiceAgg?.avgResponseSeconds != null
        ? Math.round(Number(practiceAgg.avgResponseSeconds))
        : null,
    avgTimeLimitSeconds:
      practiceAgg?.avgTimeLimitSeconds != null
        ? Math.round(Number(practiceAgg.avgTimeLimitSeconds))
        : null,
    accuracyRate,
    readiness,
  }
}

// ---------------------------------------------------------------------------
// 2. getScoreTrend
// ---------------------------------------------------------------------------
export interface TrendPoint {
  bucketStart: string
  avgScore: number
  attempts: number
  sessions: number
}

/**
 * Aggregates average score trends bucketed by day or week in the user's timezone.
 */
export async function getScoreTrend(
  userId: string,
  filters: AnalyticsFilters
): Promise<TrendPoint[]> {
  "use cache"
  safeCacheTag(getAnalyticsUserTag(userId))

  const startDate = getStartDate(filters.range)
  const tz = filters.tz || "UTC"

  // Decide bucket unit: week if "all" with span > 90 days, else day
  let bucketUnit = "day"
  if (filters.range === "all") {
    const [firstSession] = await db
      .select({ completedAt: PracticeSessionTable.completedAt })
      .from(PracticeSessionTable)
      .where(
        and(
          eq(PracticeSessionTable.userId, userId),
          eq(PracticeSessionTable.status, "completed")
        )
      )
      .orderBy(asc(PracticeSessionTable.completedAt))
      .limit(1)

    if (firstSession?.completedAt) {
      const spanDays =
        (Date.now() - firstSession.completedAt.getTime()) / (1000 * 86400)
      if (spanDays > 90) bucketUnit = "week"
    }
  }

  const conditions = [
    eq(PracticeSessionTable.userId, userId),
    eq(PracticeSessionTable.status, "completed"),
    isNotNull(SessionAttemptTable.finalScore),
  ]
  if (startDate) {
    conditions.push(gte(PracticeSessionTable.completedAt, startDate))
  }
  if (filters.domain) {
    conditions.push(eq(QuestionBankItemTable.domain, filters.domain))
  }

  const bucketSql = sql<string>`TO_CHAR(date_trunc(${sql.raw(`'${bucketUnit}'`)}, ${PracticeSessionTable.completedAt} AT TIME ZONE ${tz}), 'YYYY-MM-DD')`

  const rows = await db
    .select({
      bucketStart: bucketSql,
      avgScore: sql<number>`AVG(${SessionAttemptTable.finalScore})`,
      attempts: count(),
      sessions: sql<number>`COUNT(DISTINCT ${PracticeSessionTable.id})`,
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(and(...conditions))
    .groupBy(sql`1`)
    .orderBy(sql`1 ASC`)

  return rows.map(r => ({
    bucketStart: r.bucketStart,
    avgScore: Number(Number(r.avgScore).toFixed(1)),
    attempts: Number(r.attempts),
    sessions: Number(r.sessions),
  }))
}

// ---------------------------------------------------------------------------
// 3. getDomainStats
// ---------------------------------------------------------------------------
export interface DomainStat {
  domain: QuestionBankDomain
  avgScore: number | null
  attempts: number
  accuracyRate: number | null
  avgResponseSeconds: number | null
  avgTimeLimit: number | null
}

export interface DomainStatsResult {
  domains: DomainStat[]
  legacyAiQuestions: {
    avgScore: number | null
    attempts: number
    accuracyRate: number | null
  }
}

/**
 * Returns breakdown across all 7 CS domains + legacy AI questions.
 */
export async function getDomainStats(
  userId: string,
  filters: AnalyticsFilters
): Promise<DomainStatsResult> {
  "use cache"
  safeCacheTag(getAnalyticsUserTag(userId))

  const startDate = getStartDate(filters.range)

  const conditions = [
    eq(PracticeSessionTable.userId, userId),
    eq(PracticeSessionTable.status, "completed"),
    isNotNull(SessionAttemptTable.finalScore),
  ]
  if (startDate) {
    conditions.push(gte(PracticeSessionTable.completedAt, startDate))
  }

  const practiceRows = await db
    .select({
      domain: QuestionBankItemTable.domain,
      avgScore: sql<number | null>`AVG(${SessionAttemptTable.finalScore})`,
      attempts: count(),
      accurateCount: sql<number>`COUNT(*) FILTER (WHERE ${SessionAttemptTable.finalScore} >= ${ACCURACY_THRESHOLD})`,
      avgResponseSeconds: sql<number | null>`AVG(${SessionAttemptTable.timeTakenSeconds}) FILTER (WHERE NOT ${SessionAttemptTable.timedOut} AND ${SessionAttemptTable.timeTakenSeconds} IS NOT NULL)`,
      avgTimeLimit: sql<number | null>`AVG(${PracticeSessionTable.secondsPerQuestion}) FILTER (WHERE NOT ${SessionAttemptTable.timedOut} AND ${SessionAttemptTable.timeTakenSeconds} IS NOT NULL)`,
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(and(...conditions))
    .groupBy(QuestionBankItemTable.domain)

  const practiceMap = new Map(practiceRows.map(r => [r.domain, r]))

  // Always return all 7 domains for chart stability
  const domains: DomainStat[] = questionBankDomains.map(d => {
    const row = practiceMap.get(d)
    if (!row || row.attempts === 0) {
      return {
        domain: d,
        avgScore: null,
        attempts: 0,
        accuracyRate: null,
        avgResponseSeconds: null,
        avgTimeLimit: null,
      }
    }
    const attempts = Number(row.attempts)
    const accurateCount = Number(row.accurateCount)
    return {
      domain: d,
      avgScore:
        row.avgScore != null ? Number(Number(row.avgScore).toFixed(1)) : null,
      attempts,
      accuracyRate:
        attempts > 0 ? Number((accurateCount / attempts).toFixed(2)) : null,
      avgResponseSeconds:
        row.avgResponseSeconds != null
          ? Math.round(Number(row.avgResponseSeconds))
          : null,
      avgTimeLimit:
        row.avgTimeLimit != null ? Math.round(Number(row.avgTimeLimit)) : null,
    }
  })

  // Legacy AI questions
  let legacyAiQuestions = {
    avgScore: null as number | null,
    attempts: 0,
    accuracyRate: null as number | null,
  }

  if (!filters.domain) {
    const legacyConditions = [
      eq(JobInfoTable.userId, userId),
      isNotNull(QuestionTable.score),
    ]
    if (startDate) {
      legacyConditions.push(gte(QuestionTable.updatedAt, startDate))
    }

    const [legacyRow] = await db
      .select({
        avgScore: sql<number | null>`AVG(${QuestionTable.score})`,
        attempts: count(),
        accurateCount: sql<number>`COUNT(*) FILTER (WHERE ${QuestionTable.score} >= ${ACCURACY_THRESHOLD})`,
      })
      .from(QuestionTable)
      .innerJoin(JobInfoTable, eq(QuestionTable.jobInfoId, JobInfoTable.id))
      .where(and(...legacyConditions))

    const attempts = legacyRow?.attempts ?? 0
    if (attempts > 0) {
      legacyAiQuestions = {
        avgScore:
          legacyRow.avgScore != null
            ? Number(Number(legacyRow.avgScore).toFixed(1))
            : null,
        attempts,
        accuracyRate: Number((legacyRow.accurateCount / attempts).toFixed(2)),
      }
    }
  }

  return { domains, legacyAiQuestions }
}

// ---------------------------------------------------------------------------
// 4. getDifficultyStats
// ---------------------------------------------------------------------------
export interface DifficultyStat {
  difficulty: QuestionDifficulty
  attempts: number
  avgScore: number | null
  accuracyRate: number | null
}

/**
 * Returns breakdown across easy, medium, and hard difficulties.
 */
export async function getDifficultyStats(
  userId: string,
  filters: AnalyticsFilters
): Promise<DifficultyStat[]> {
  "use cache"
  safeCacheTag(getAnalyticsUserTag(userId))

  const startDate = getStartDate(filters.range)

  // 1. Practice attempts by bankQuestion difficulty
  const practiceConditions = [
    eq(PracticeSessionTable.userId, userId),
    eq(PracticeSessionTable.status, "completed"),
    isNotNull(SessionAttemptTable.finalScore),
  ]
  if (startDate) {
    practiceConditions.push(gte(PracticeSessionTable.completedAt, startDate))
  }
  if (filters.domain) {
    practiceConditions.push(eq(QuestionBankItemTable.domain, filters.domain))
  }

  const practiceRows = await db
    .select({
      difficulty: QuestionBankItemTable.difficulty,
      attempts: count(),
      sumScore: sql<number>`COALESCE(SUM(${SessionAttemptTable.finalScore}), 0)`,
      accurateCount: sql<number>`COUNT(*) FILTER (WHERE ${SessionAttemptTable.finalScore} >= ${ACCURACY_THRESHOLD})`,
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(and(...practiceConditions))
    .groupBy(QuestionBankItemTable.difficulty)

  const diffMap = new Map(
    practiceRows.map(r => [
      r.difficulty,
      {
        attempts: Number(r.attempts),
        sumScore: Number(r.sumScore),
        accurateCount: Number(r.accurateCount),
      },
    ])
  )

  // 2. Legacy questions (when no domain filter)
  if (!filters.domain) {
    const legacyConditions = [
      eq(JobInfoTable.userId, userId),
      isNotNull(QuestionTable.score),
    ]
    if (startDate) {
      legacyConditions.push(gte(QuestionTable.updatedAt, startDate))
    }

    const legacyRows = await db
      .select({
        difficulty: QuestionTable.difficulty,
        attempts: count(),
        sumScore: sql<number>`COALESCE(SUM(${QuestionTable.score}), 0)`,
        accurateCount: sql<number>`COUNT(*) FILTER (WHERE ${QuestionTable.score} >= ${ACCURACY_THRESHOLD})`,
      })
      .from(QuestionTable)
      .innerJoin(JobInfoTable, eq(QuestionTable.jobInfoId, JobInfoTable.id))
      .where(and(...legacyConditions))
      .groupBy(QuestionTable.difficulty)

    for (const r of legacyRows) {
      const existing = diffMap.get(r.difficulty) ?? {
        attempts: 0,
        sumScore: 0,
        accurateCount: 0,
      }
      existing.attempts += Number(r.attempts)
      existing.sumScore += Number(r.sumScore)
      existing.accurateCount += Number(r.accurateCount)
      diffMap.set(r.difficulty, existing)
    }
  }

  // Always return easy, medium, hard
  return questionDifficulties.map(diff => {
    const data = diffMap.get(diff)
    if (!data || data.attempts === 0) {
      return {
        difficulty: diff,
        attempts: 0,
        avgScore: null,
        accuracyRate: null,
      }
    }
    return {
      difficulty: diff,
      attempts: data.attempts,
      avgScore: Number((data.sumScore / data.attempts).toFixed(1)),
      accuracyRate: Number((data.accurateCount / data.attempts).toFixed(2)),
    }
  })
}

// ---------------------------------------------------------------------------
// 5. getWeakAreas
// ---------------------------------------------------------------------------
export interface WeakDomainItem {
  domain: QuestionBankDomain
  avgScore: number
  attempts: number
}

export interface WeakSubtopicItem {
  domain: QuestionBankDomain
  subtopic: string
  avgScore: number
  attempts: number
}

export interface MissedKeywordItem {
  keyword: string
  count: number
  primaryDomain: QuestionBankDomain
}

export interface WeakAreasResult {
  weakDomains: WeakDomainItem[]
  weakSubtopics: WeakSubtopicItem[]
  topMissedKeywords: MissedKeywordItem[]
}

/**
 * Returns weakest domains, subtopics, and most frequently missed keywords.
 */
export async function getWeakAreas(
  userId: string,
  filters: AnalyticsFilters
): Promise<WeakAreasResult> {
  "use cache"
  safeCacheTag(getAnalyticsUserTag(userId))

  const startDate = getStartDate(filters.range)

  const conditions = [
    eq(PracticeSessionTable.userId, userId),
    eq(PracticeSessionTable.status, "completed"),
    isNotNull(SessionAttemptTable.finalScore),
  ]
  if (startDate) {
    conditions.push(gte(PracticeSessionTable.completedAt, startDate))
  }
  if (filters.domain) {
    conditions.push(eq(QuestionBankItemTable.domain, filters.domain))
  }

  // (1) Weakest domains with >= MIN_ATTEMPTS_FOR_WEAK_AREA
  const weakDomainsRows = await db
    .select({
      domain: QuestionBankItemTable.domain,
      avgScore: sql<number>`AVG(${SessionAttemptTable.finalScore})`,
      attempts: count(),
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(and(...conditions))
    .groupBy(QuestionBankItemTable.domain)
    .having(gte(count(), MIN_ATTEMPTS_FOR_WEAK_AREA))
    .orderBy(asc(sql`AVG(${SessionAttemptTable.finalScore})`))
    .limit(5)

  const weakDomains: WeakDomainItem[] = weakDomainsRows.map(r => ({
    domain: r.domain,
    avgScore: Number(Number(r.avgScore).toFixed(1)),
    attempts: Number(r.attempts),
  }))

  // (2) Weakest subtopics with >= MIN_ATTEMPTS_FOR_WEAK_AREA
  const weakSubtopicsRows = await db
    .select({
      domain: QuestionBankItemTable.domain,
      subtopic: QuestionBankItemTable.subtopic,
      avgScore: sql<number>`AVG(${SessionAttemptTable.finalScore})`,
      attempts: count(),
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(and(...conditions))
    .groupBy(QuestionBankItemTable.domain, QuestionBankItemTable.subtopic)
    .having(gte(count(), MIN_ATTEMPTS_FOR_WEAK_AREA))
    .orderBy(asc(sql`AVG(${SessionAttemptTable.finalScore})`))
    .limit(5)

  const weakSubtopics: WeakSubtopicItem[] = weakSubtopicsRows.map(r => ({
    domain: r.domain,
    subtopic: r.subtopic,
    avgScore: Number(Number(r.avgScore).toFixed(1)),
    attempts: Number(r.attempts),
  }))

  // (3) Top missed keywords via unnest(missedKeywords)
  const missedKeywordsRows = await db
    .select({
      keyword: sql<string>`lower(trim(unnest(${SessionAttemptTable.missedKeywords})))`,
      primaryDomain: QuestionBankItemTable.domain,
      count: count(),
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(
      and(
        ...conditions,
        sql`array_length(${SessionAttemptTable.missedKeywords}, 1) > 0`
      )
    )
    .groupBy(
      sql`lower(trim(unnest(${SessionAttemptTable.missedKeywords})))`,
      QuestionBankItemTable.domain
    )
    .orderBy(desc(count()))
    .limit(TOP_MISSED_KEYWORDS)

  // Consolidate in case the same keyword was missed across multiple domains
  const keywordMap = new Map<string, { count: number; primaryDomain: QuestionBankDomain }>()
  for (const r of missedKeywordsRows) {
    const existing = keywordMap.get(r.keyword)
    if (!existing) {
      keywordMap.set(r.keyword, {
        count: Number(r.count),
        primaryDomain: r.primaryDomain,
      })
    } else {
      existing.count += Number(r.count)
    }
  }

  const topMissedKeywords: MissedKeywordItem[] = Array.from(
    keywordMap.entries()
  )
    .map(([keyword, val]) => ({
      keyword,
      count: val.count,
      primaryDomain: val.primaryDomain,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_MISSED_KEYWORDS)

  return { weakDomains, weakSubtopics, topMissedKeywords }
}

// ---------------------------------------------------------------------------
// 6. getRecentSessions
// ---------------------------------------------------------------------------
export interface RecentSessionItem {
  sessionId: string
  completedAt: Date | null
  status: "completed" | "abandoned"
  overallScore: number | null
  questionCount: number
  domains: QuestionBankDomain[]
}

/**
 * Returns latest completed or abandoned sessions.
 */
export async function getRecentSessions(
  userId: string,
  limit: number = RECENT_SESSIONS_LIMIT
): Promise<RecentSessionItem[]> {
  "use cache"
  safeCacheTag(getAnalyticsUserTag(userId))

  const sessions = await db.query.PracticeSessionTable.findMany({
    where: and(
      eq(PracticeSessionTable.userId, userId),
      ne(PracticeSessionTable.status, "in_progress")
    ),
    orderBy: [desc(PracticeSessionTable.completedAt)],
    limit,
    columns: {
      id: true,
      completedAt: true,
      status: true,
      overallScore: true,
      questionCount: true,
      domains: true,
    },
  })

  return sessions.map(s => ({
    sessionId: s.id,
    completedAt: s.completedAt,
    status: s.status as "completed" | "abandoned",
    overallScore: s.overallScore,
    questionCount: s.questionCount,
    domains: s.domains,
  }))
}

// ---------------------------------------------------------------------------
// 7. getInterviewStats
// ---------------------------------------------------------------------------
export interface InterviewStatsResult {
  count: number
  totalDurationSeconds: number
}

/**
 * Parses duration strings ("HH:MM:SS" or "MM:SS") into total seconds.
 */
function parseDurationToSeconds(duration: string): number {
  if (!duration) return 0
  const parts = duration.split(":").map(p => parseInt(p, 10))
  if (parts.some(isNaN)) return 0
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1]
  }
  return 0
}

/**
 * Aggregates mock voice interview count and total duration in seconds.
 * Note: When a CS domain filter is active, interviews are hidden (returns 0).
 */
export async function getInterviewStats(
  userId: string,
  filters: AnalyticsFilters
): Promise<InterviewStatsResult> {
  "use cache"
  safeCacheTag(getAnalyticsUserTag(userId))

  // If a domain filter is active, voice interviews do not belong to CS bank domains
  if (filters.domain) {
    return { count: 0, totalDurationSeconds: 0 }
  }

  const startDate = getStartDate(filters.range)

  const conditions = [eq(JobInfoTable.userId, userId)]
  if (startDate) {
    conditions.push(gte(InterviewTable.createdAt, startDate))
  }

  const rows = await db
    .select({
      duration: InterviewTable.duration,
    })
    .from(InterviewTable)
    .innerJoin(JobInfoTable, eq(InterviewTable.jobInfoId, JobInfoTable.id))
    .where(and(...conditions))

  const totalDurationSeconds = rows.reduce(
    (acc, r) => acc + parseDurationToSeconds(r.duration),
    0
  )

  return {
    count: rows.length,
    totalDurationSeconds,
  }
}

// ---------------------------------------------------------------------------
// 8. getBenchmarks
// ---------------------------------------------------------------------------
export interface BenchmarkDomainComparison {
  domain: QuestionBankDomain
  userAvgScore: number | null
  userAttempts: number
  platformAvgScore: number | null // null if COUNT(DISTINCT userId) < BENCHMARK_MIN_USERS
  qualifiesForComparison: boolean // userAttempts >= MIN_ATTEMPTS_FOR_WEAK_AREA && platformAvgScore !== null
  diff: number | null // userAvgScore - platformAvgScore (if both exist)
}

export interface BenchmarksResult {
  hasAnyBenchmarkData: boolean
  comparisons: BenchmarkDomainComparison[]
}

/**
 * Aggregates platform average score per domain across ALL users' completed sessions.
 * 
 * Privacy & Anonymity rules:
 * - Enforces HAVING COUNT(DISTINCT userId) >= BENCHMARK_MIN_USERS in pure SQL.
 * - Returns ZERO user IDs, ZERO per-user rows, and ZERO attempt content.
 * - When requesting user has < MIN_ATTEMPTS_FOR_WEAK_AREA, comparison is marked as not enough data.
 * - Cached with global 'analytics-benchmarks' tag and user's analytics tag (staleness: up to 1 hour).
 */
export async function getBenchmarks(
  userId: string,
  filters: AnalyticsFilters
): Promise<BenchmarksResult> {
  "use cache"
  safeCacheTag(getGlobalTag("analytics-benchmarks"))
  safeCacheTag(getAnalyticsUserTag(userId))

  const startDate = getStartDate(filters.range)

  // 1. Platform aggregations per domain (enforcing privacy threshold in SQL)
  const platformConditions = [
    eq(PracticeSessionTable.status, "completed"),
    isNotNull(SessionAttemptTable.finalScore),
  ]
  if (startDate) {
    platformConditions.push(gte(PracticeSessionTable.completedAt, startDate))
  }
  if (filters.domain) {
    platformConditions.push(eq(QuestionBankItemTable.domain, filters.domain))
  }

  const platformRows = await db
    .select({
      domain: QuestionBankItemTable.domain,
      avgScore: sql<number | null>`AVG(${SessionAttemptTable.finalScore})`,
      distinctUsers: sql<number>`COUNT(DISTINCT ${PracticeSessionTable.userId})`,
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(and(...platformConditions))
    .groupBy(QuestionBankItemTable.domain)
    .having(gte(sql`COUNT(DISTINCT ${PracticeSessionTable.userId})`, BENCHMARK_MIN_USERS))

  const platformMap = new Map<QuestionBankDomain, number>()
  for (const r of platformRows) {
    if (r.avgScore != null) {
      platformMap.set(r.domain, Number(Number(r.avgScore).toFixed(1)))
    }
  }

  // 2. Requesting user's stats in the same window
  const userConditions = [
    eq(PracticeSessionTable.userId, userId),
    eq(PracticeSessionTable.status, "completed"),
    isNotNull(SessionAttemptTable.finalScore),
  ]
  if (startDate) {
    userConditions.push(gte(PracticeSessionTable.completedAt, startDate))
  }
  if (filters.domain) {
    userConditions.push(eq(QuestionBankItemTable.domain, filters.domain))
  }

  const userRows = await db
    .select({
      domain: QuestionBankItemTable.domain,
      avgScore: sql<number | null>`AVG(${SessionAttemptTable.finalScore})`,
      attempts: count(),
    })
    .from(SessionAttemptTable)
    .innerJoin(
      PracticeSessionTable,
      eq(SessionAttemptTable.sessionId, PracticeSessionTable.id)
    )
    .innerJoin(
      QuestionBankItemTable,
      eq(SessionAttemptTable.bankQuestionId, QuestionBankItemTable.id)
    )
    .where(and(...userConditions))
    .groupBy(QuestionBankItemTable.domain)

  const userMap = new Map<QuestionBankDomain, { avgScore: number; attempts: number }>()
  for (const r of userRows) {
    if (r.avgScore != null) {
      userMap.set(r.domain, {
        avgScore: Number(Number(r.avgScore).toFixed(1)),
        attempts: Number(r.attempts),
      })
    }
  }

  const domainsToEvaluate = filters.domain ? [filters.domain] : questionBankDomains

  const comparisons: BenchmarkDomainComparison[] = domainsToEvaluate.map(domain => {
    const platformAvg = platformMap.get(domain) ?? null
    const userData = userMap.get(domain)
    const userAvgScore = userData?.avgScore ?? null
    const userAttempts = userData?.attempts ?? 0

    const qualifiesForComparison =
      userAttempts >= MIN_ATTEMPTS_FOR_WEAK_AREA && platformAvg !== null
    const diff =
      userAvgScore != null && platformAvg != null
        ? Number((userAvgScore - platformAvg).toFixed(1))
        : null

    return {
      domain,
      userAvgScore,
      userAttempts,
      platformAvgScore: platformAvg,
      qualifiesForComparison,
      diff,
    }
  })

  const hasAnyBenchmarkData = comparisons.some(c => c.platformAvgScore !== null)

  return {
    hasAnyBenchmarkData,
    comparisons,
  }
}

// ---------------------------------------------------------------------------
// 9. getInterviewRatings
// ---------------------------------------------------------------------------
export interface InterviewRatingPoint {
  interviewId: string
  date: string
  rating: number
}

export interface InterviewRatingsResult {
  ratedPoints: InterviewRatingPoint[]
  unratedCount: number
  avgRating: number | null
}

/**
 * Aggregates rated and unrated voice mock interviews for the user.
 */
export async function getInterviewRatings(
  userId: string,
  filters: AnalyticsFilters
): Promise<InterviewRatingsResult> {
  "use cache"
  safeCacheTag(getAnalyticsUserTag(userId))

  if (filters.domain) {
    return { ratedPoints: [], unratedCount: 0, avgRating: null }
  }

  const startDate = getStartDate(filters.range)
  const conditions = [eq(JobInfoTable.userId, userId)]
  if (startDate) {
    conditions.push(gte(InterviewTable.createdAt, startDate))
  }

  const rows = await db
    .select({
      id: InterviewTable.id,
      rating: InterviewTable.rating,
      createdAt: InterviewTable.createdAt,
    })
    .from(InterviewTable)
    .innerJoin(JobInfoTable, eq(InterviewTable.jobInfoId, JobInfoTable.id))
    .where(and(...conditions))
    .orderBy(asc(InterviewTable.createdAt))

  let unratedCount = 0
  const ratedPoints: InterviewRatingPoint[] = []

  for (const r of rows) {
    if (r.rating != null) {
      ratedPoints.push({
        interviewId: r.id,
        date: r.createdAt.toISOString(),
        rating: Number(Number(r.rating).toFixed(1)),
      })
    } else {
      unratedCount++
    }
  }

  const avgRating =
    ratedPoints.length > 0
      ? Number(
          (
            ratedPoints.reduce((sum, p) => sum + p.rating, 0) /
            ratedPoints.length
          ).toFixed(1)
        )
      : null

  return {
    ratedPoints,
    unratedCount,
    avgRating,
  }
}

