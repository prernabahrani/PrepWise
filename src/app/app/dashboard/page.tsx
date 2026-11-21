import { Suspense } from "react"
import { cookies } from "next/headers"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"
import { analyticsFilterSchema } from "@/features/analytics/schemas"
import {
  getBenchmarks,
  getDifficultyStats,
  getDomainStats,
  getInterviewRatings,
  getInterviewStats,
  getKpis,
  getRecentSessions,
  getScoreTrend,
  getWeakAreas,
} from "@/features/analytics/queries"
import { TimezoneSync } from "@/features/analytics/components/TimezoneSync"
import { DashboardFilters } from "@/features/analytics/components/DashboardFilters"
import { KpiCards } from "@/features/analytics/components/KpiCards"
import { ScoreTrendCard } from "@/features/analytics/components/ScoreTrendCard"
import { DomainPerformanceCard } from "@/features/analytics/components/DomainPerformanceCard"
import { DifficultyBreakdownCard } from "@/features/analytics/components/DifficultyBreakdownCard"
import { AiQuestionsCard } from "@/features/analytics/components/AiQuestionsCard"
import { WeakAreasCard } from "@/features/analytics/components/WeakAreasCard"
import { RecentSessionsCard } from "@/features/analytics/components/RecentSessionsCard"
import { BenchmarksCard } from "@/features/analytics/components/BenchmarksCard"
import { InterviewRatingsCard } from "@/features/analytics/components/InterviewRatingsCard"
import {
  BrandNewUserEmptyState,
  FilterEmptyBanner,
} from "@/features/analytics/components/AnalyticsEmptyState"
import {
  BenchmarksSkeleton,
  DifficultySkeleton,
  DomainPerformanceSkeleton,
  InterviewRatingsSkeleton,
  KpisSkeleton,
  RecentSessionsSkeleton,
  ScoreTrendSkeleton,
  WeakAreasSkeleton,
} from "@/features/analytics/components/DashboardSkeletons"

export const metadata = {
  title: "Analytics Dashboard — PrepWise",
  description: "Track your interview readiness, scores, domain mastery, and focus areas.",
}

interface DashboardPageProps {
  searchParams: Promise<{
    range?: string
    domain?: string
  }>
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const { userId, redirectToSignIn } = await getCurrentUser()
  if (userId == null) return redirectToSignIn()

  const params = await searchParams
  const cookieStore = await cookies()
  const rawTz = cookieStore.get("tz")?.value

  // Parse filters with Zod fallback to defaults (never throws)
  const filters = analyticsFilterSchema.parse({
    range: params.range,
    domain: params.domain,
    tz: rawTz,
  })

  return (
    <div className="container max-w-7xl my-6 space-y-6 px-4 sm:px-6">
      {/* Timezone synchronizer (runs on client, sets cookie if missing/changed) */}
      <TimezoneSync serverTz={filters.tz} />

      {/* Header & Description */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
          Performance Analytics
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Comprehensive score progression, response speed, domain mastery, and targeted interview readiness.
        </p>
      </div>

      {/* URL-driven Filter Bar */}
      <DashboardFilters
        currentRange={filters.range}
        currentDomain={filters.domain}
        activeTimezone={filters.tz}
      />

      {/* Section 1: KPI Cards & Overview */}
      <Suspense fallback={<KpisSkeleton />}>
        <KpisSection userId={userId} filters={filters} />
      </Suspense>

      {/* Section 2: Score Trend & Domain Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <Suspense fallback={<ScoreTrendSkeleton />}>
          <ScoreTrendSection userId={userId} filters={filters} />
        </Suspense>

        <Suspense fallback={<DomainPerformanceSkeleton />}>
          <DomainPerformanceSection userId={userId} filters={filters} />
        </Suspense>
      </div>

      {/* Section 3: Comparative Benchmark (Platform Comparison) */}
      <Suspense fallback={<BenchmarksSkeleton />}>
        <BenchmarksSection userId={userId} filters={filters} />
      </Suspense>

      {/* Section 4: Difficulty Breakdown & Weak Areas Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <Suspense fallback={<DifficultySkeleton />}>
          <DifficultySection userId={userId} filters={filters} />
        </Suspense>

        <Suspense fallback={<WeakAreasSkeleton />}>
          <WeakAreasSection userId={userId} filters={filters} />
        </Suspense>
      </div>

      {/* Section 5: Voice Interview Ratings & Recent Sessions History */}
      <div className="space-y-6">
        <Suspense fallback={<InterviewRatingsSkeleton />}>
          <InterviewRatingsSection userId={userId} filters={filters} />
        </Suspense>

        <Suspense fallback={<RecentSessionsSkeleton />}>
          <RecentSessionsSection userId={userId} />
        </Suspense>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Async Server Section Components
// ---------------------------------------------------------------------------

async function KpisSection({
  userId,
  filters,
}: {
  userId: string
  filters: ReturnType<typeof analyticsFilterSchema.parse>
}) {
  const [kpis, interviewStats, recent] = await Promise.all([
    getKpis(userId, filters),
    getInterviewStats(userId, filters),
    getRecentSessions(userId, 1),
  ])

  // Brand new user detection: 0 practice sessions ever
  if (recent.length === 0 && kpis.sessionsCompleted === 0 && kpis.questionsAnswered === 0) {
    return <BrandNewUserEmptyState />
  }

  // Filter matched 0 sessions
  const hasZeroResults = kpis.sessionsCompleted === 0 && kpis.questionsAnswered === 0

  return (
    <div className="space-y-4">
      {hasZeroResults && (
        <FilterEmptyBanner hasDomainFilter={Boolean(filters.domain)} />
      )}
      <KpiCards kpis={kpis} interviewStats={interviewStats} />
    </div>
  )
}

async function ScoreTrendSection({
  userId,
  filters,
}: {
  userId: string
  filters: ReturnType<typeof analyticsFilterSchema.parse>
}) {
  const points = await getScoreTrend(userId, filters)
  return <ScoreTrendCard points={points} />
}

async function DomainPerformanceSection({
  userId,
  filters,
}: {
  userId: string
  filters: ReturnType<typeof analyticsFilterSchema.parse>
}) {
  const domainStats = await getDomainStats(userId, filters)
  return (
    <div className="space-y-6">
      <DomainPerformanceCard domains={domainStats.domains} />
      {/* Job-specific AI Questions card (only when data exists and no domain filter) */}
      {!filters.domain && domainStats.legacyAiQuestions.attempts > 0 && (
        <AiQuestionsCard data={domainStats.legacyAiQuestions} />
      )}
    </div>
  )
}

async function DifficultySection({
  userId,
  filters,
}: {
  userId: string
  filters: ReturnType<typeof analyticsFilterSchema.parse>
}) {
  const stats = await getDifficultyStats(userId, filters)
  return <DifficultyBreakdownCard stats={stats} />
}

async function WeakAreasSection({
  userId,
  filters,
}: {
  userId: string
  filters: ReturnType<typeof analyticsFilterSchema.parse>
}) {
  const data = await getWeakAreas(userId, filters)
  return <WeakAreasCard data={data} />
}

async function BenchmarksSection({
  userId,
  filters,
}: {
  userId: string
  filters: ReturnType<typeof analyticsFilterSchema.parse>
}) {
  const data = await getBenchmarks(userId, filters)
  return <BenchmarksCard data={data} />
}

async function InterviewRatingsSection({
  userId,
  filters,
}: {
  userId: string
  filters: ReturnType<typeof analyticsFilterSchema.parse>
}) {
  const data = await getInterviewRatings(userId, filters)
  return <InterviewRatingsCard data={data} />
}

async function RecentSessionsSection({ userId }: { userId: string }) {
  const sessions = await getRecentSessions(userId)
  return <RecentSessionsCard sessions={sessions} />
}
