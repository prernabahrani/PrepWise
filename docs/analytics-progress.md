# Analytics Module — Data Layer Progress

## Conventions & Real Table/Column Names
- `practice_sessions`: `id` (uuid PK), `userId` (varchar FK users.id), `domains` (text[]), `difficulty` (enum), `questionCount` (int), `secondsPerQuestion` (int), `status` (enum: in_progress|completed|abandoned), `startedAt` (timestamptz), `completedAt` (timestamptz), `overallScore` (real).
- `session_attempts`: `id` (uuid PK), `sessionId` (uuid FK cascade), `bankQuestionId` (uuid FK restrict), `orderIndex` (int), `presentedAt` (timestamptz), `submittedAt` (timestamptz), `answerText` (text), `timeTakenSeconds` (int), `timedOut` (boolean), `keywordScore` (real), `semanticScore` (real), `llmScore` (real), `finalScore` (real), `matchedKeywords` (text[]), `missedKeywords` (text[]), `feedback` (text), `evaluationStatus` (enum: pending|evaluated|failed).
- `question_bank_items`: `id` (uuid PK), `domain` (enum: dsa|algorithms|os|dbms|networks|oop|hr), `type` (enum: technical|hr), `difficulty` (enum: easy|medium|hard), `subtopic` (varchar), `text` (text), `modelAnswer` (text), `keywords` (text[]), `isActive` (boolean).
- `questions` (legacy AI): `id` (uuid PK), `jobInfoId` (uuid FK cascade to job_info.id), `text` (varchar), `difficulty` (enum), `answer` (text), `feedback` (text), `score` (real), `createdAt` (timestamptz), `updatedAt` (timestamptz - feedback saved timestamp).
- `job_info`: `id` (uuid PK), `userId` (varchar FK users.id), `title` (varchar), `name` (varchar), `experienceLevel` (enum), `description` (varchar).
- `interviews`: `id` (uuid PK), `jobInfoId` (uuid FK cascade to job_info.id), `duration` (varchar "HH:MM:SS"), `feedback` (varchar), `createdAt` (timestamptz), `updatedAt` (timestamptz).

## Cache Architecture
- Extended `CacheTag` in `src/lib/dataCache.ts` with `"analytics"`.
- Tag helper: `getAnalyticsUserTag(userId)` producing `user:${userId}:analytics`.
- Invalidation: `revalidateAnalyticsCache(userId)` called on session completion/evaluations, legacy question feedback persistence, and interview completion.

## Indexes Added
- `practice_sessions(userId, status, completedAt)`: Optimizes completed session history and range-based KPI aggregations.
- `job_info(userId)`: Optimizes resolving user's job descriptions for legacy questions and interviews joins.
- `questions(jobInfoId, score)`: Optimizes filtering legacy scored questions by job description.
- `interviews(jobInfoId)`: Optimizes joining user's mock interviews.

## Aggregation Specifications
- Scored practice attempts from completed sessions in range (`status = 'completed'`, `finalScore IS NOT NULL`).
- Legacy scored questions in range (`score IS NOT NULL`, filtered by `updatedAt` when no domain filter active).
- Timed-out/empty attempts count towards accuracy denominator with 0 score.
- Pure SQL aggregations (GROUP BY, date_trunc, unnest, AVG, COUNT, FILTER). Zero in-memory loads.

## Query Signatures (`src/features/analytics/queries.ts`)
- `getKpis(userId: string, filters: AnalyticsFilterInput): Promise<KpisResult>`: sessionsCompleted, questionsAnswered, avgScore, avgResponseSeconds, avgTimeLimitSeconds, accuracyRate, readiness ({ value, recentAvg, coverage, domainsCovered }).
- `getScoreTrend(userId: string, filters: AnalyticsFilterInput): Promise<TrendPoint[]>`: date (YYYY-MM-DD or YYYY-MM-DD HH:00), avgScore, count (parameterized timezone, positional grouping).
- `getDomainStats(userId: string, filters: AnalyticsFilterInput): Promise<DomainStat[]>`: 7 domains (dsa, algorithms, os, dbms, networks, oop, hr) + legacy AI breakdown.
- `getDifficultyStats(userId: string, filters: AnalyticsFilterInput): Promise<DifficultyStat[]>`: 3 tiers (easy, medium, hard) combining practice + legacy.
- `getWeakAreas(userId: string, filters: AnalyticsFilterInput): Promise<WeakAreasResult>`: weakDomains, weakSubtopics, topMissedKeywords (unnest).
- `getRecentSessions(userId: string, limit?: number): Promise<RecentSessionSummary[]>`: completed & abandoned sessions (excludes in_progress).
- `getInterviewStats(userId: string, filters: AnalyticsFilterInput): Promise<InterviewStatsResult>`: totalInterviews, totalSeconds, avgDurationSeconds.

## Invalidation Hooks & Constants
- Constants: `src/features/analytics/constants.ts` (thresholds, weights summing to 1.0, limits).
- Invalidation: `src/features/analytics/dbCache.ts` (`revalidateAnalyticsCache`).
- Trigger points:
  - `src/features/practice/dbCache.ts`: `revalidatePracticeSessionCache` -> invalidates analytics.
  - `src/features/questions/dbCache.ts`: `revalidateQuestionCache` -> resolves userId -> invalidates analytics.
  - `src/features/interviews/dbCache.ts`: `revalidateInterviewCache` -> resolves userId -> invalidates analytics.

## Verification
- Proof scripts: `scripts/analytics-demo-data.ts` (seed demo data) and `scripts/analytics-check.ts` (test aggregations vs raw calculations).
- Status: All tests passed across multiple filter cases; `npm run lint`, `npx tsc --noEmit`, and `npm run build` all pass cleanly with 0 errors.

## Step 2: Dashboard UI Layer
- Routes: `/app/dashboard` (server page with section-level `<Suspense>` boundaries, `loading.tsx`, `error.tsx`).
- Components & Props:
  - `KpiCards`: `kpis: KpiResults`, `interviewStats: InterviewStatsResult`
  - `ScoreTrendCard`: `points: TrendPoint[]` (Recharts Area chart, 0/1/2+ points states, accessible table fallback)
  - `DomainPerformanceCard`: `domains: DomainStat[]` (score bars + response vs limit bars, accessible table fallback)
  - `DifficultyBreakdownCard`: `stats: DifficultyStat[]` (easy/medium/hard accuracy progress + volume)
  - `AiQuestionsCard`: `data: { avgScore, attempts, accuracyRate }` (job-specific AI questions)
  - `WeakAreasCard`: `data: WeakAreasResult` (weak topics & top missed keywords with prefilled drill links)
  - `RecentSessionsCard`: `sessions: RecentSessionItem[]` (color-coded scores, status, report links)
  - `DashboardFilters`: `currentRange: DateRange`, `currentDomain?: QuestionBankDomain`, `activeTimezone: string`
  - `TimezoneSync`: `serverTz: string` (syncs `tz` cookie with client IANA timezone, router.refresh once)
- Filter/TZ Behaviour: URL search params drive filters without client data fetching; invalid inputs fall back gracefully via Zod `.catch()`; `tz` is preserved as part of the query cache key.
- Files Changed Outside `src/features/analytics`:
  - `src/app/app/_Navbar.tsx` (always-visible Dashboard button with active styling)
  - `src/app/layout.tsx` (wrapped with `TooltipProvider`)
  - `src/app/app/practice/new/page.tsx` (reads & validates `domains` & `difficulty` searchParams)
  - `src/features/practice/components/PracticeSetupForm.tsx` (accepts `defaultDomains` & `defaultDifficulty` props)
- Open issues: None. Typecheck, lint (0 new warnings), and build compile cleanly.

## Step 3: Hardening, Benchmarks & Voice Ratings
- Comparative Benchmarks: Added `getBenchmarks` with SQL `HAVING COUNT(DISTINCT userId) >= 5` privacy enforcement (0 user IDs exposed) and `BenchmarksCard` with paired bars and data table fallback.
- Voice-Interview Ratings: Added `rating` real column on `interviews` (migration `0003_brainy_felicia_hardy.sql`); pure defensive parser `parseInterviewRating` (9/9 asserts pass); hooked into `updateInterviewDb` without breaking feedback text; added `InterviewRatingsCard`.
- Backfill Script: `scripts/backfill-interview-ratings.ts` with `--dry-run` default tested on live DB.
- Viva Reference: Created comprehensive reference documentation in `docs/analytics-module.md`.
- Verification Status: All checks (`analytics:check` with peers, `tsc --noEmit`, `npm run lint`, `npm run build`) pass cleanly with 100% mathematical parity and zero warnings on new code.


