# PrepWise — User Analytics Dashboard Architecture & Viva Reference

## 1. Data Flow Architecture

```mermaid
graph TD
    User([User in Browser]) -->|HTTP GET /app/dashboard?range=30d&domain=dsa| Page[app/dashboard/page.tsx Server Component]
    
    subgraph Security & Filter Pipeline
        Page --> Auth[getCurrentUser Auth Guard]
        Page --> Schema[analyticsFilterSchema Zod Parser + .catch Fallbacks]
        Page --> Cookie[Read 'tz' Cookie via cookies]
        Page --> Sync[TimezoneSync Component validates IANA name]
    end

    subgraph Parallel Suspense Aggregations
        Page --> S1[KpisSection]
        Page --> S2[ScoreTrendSection]
        Page --> S3[BenchmarksSection]
        Page --> S4[DomainPerformanceSection]
        Page --> S5[DifficultySection]
        Page --> S6[WeakAreasSection]
        Page --> S7[InterviewRatingsSection]
        Page --> S8[RecentSessionsSection]
    end

    subgraph Database Layer [PostgreSQL via Drizzle ORM]
        S1 --> Q1[getKpis SQL Aggregation]
        S2 --> Q2[getScoreTrend date_trunc at user tz]
        S3 --> Q3[getBenchmarks SQL HAVING count >= 5]
        S4 --> Q4[getDomainStats 7 CS domains]
        S5 --> Q5[getDifficultyStats easy/med/hard]
        S6 --> Q6[getWeakAreas unnest missedKeywords]
        S7 --> Q7[getInterviewRatings parsed ratings]
        S8 --> Q8[getRecentSessions completed/abandoned]
    end

    subgraph Cache Layer [Next.js 'use cache' + Tags]
        Q1 -.-> C1[(user:userId:analytics)]
        Q2 -.-> C1
        Q3 -.-> C2[(global:analytics-benchmarks + user:userId:analytics)]
        Q4 -.-> C1
        Q5 -.-> C1
        Q6 -.-> C1
        Q7 -.-> C1
    end
```

---

## 2. Metric Definitions & Formulas

| Metric | Formula / Algorithm | Constant Source | Rationale & Practical Limitations |
| :--- | :--- | :--- | :--- |
| **Accuracy Rate** | `COUNT(finalScore >= 6.0) / COUNT(*)` | `ACCURACY_THRESHOLD = 6` | Measures competency threshold. Timed-out or empty attempts count with score 0 in the denominator to prevent inflation. |
| **Average Score** | `AVG(finalScore)` over scored completed attempts | `0.0 – 10.0 scale` | True SQL arithmetic mean across evaluated attempts in range. Null when no scored questions exist. |
| **Response Time** | `AVG(timeTakenSeconds)` filtered by non-timeout | `avgResponseSeconds` vs `secondsPerQuestion` limit | Compares actual thinking/typing speed against allowed timer. Ignores timeouts to prevent artificially skewing mean upward. |
| **Readiness Score** | `round(100 * (0.7 * (recentAvg / 10) + 0.3 * (domainsCovered / 7)))` | `READINESS_WEIGHT_SCORE = 0.7`<br>`READINESS_WEIGHT_COVERAGE = 0.3`<br>`READINESS_RECENT_SESSIONS = 5`<br>`READINESS_COVERAGE_MIN_ATTEMPTS = 3` | Balanced indicator combining recent performance (last 5 sessions) and domain breadth across all 7 CS domains. Clearly labeled as an indicator, not a hiring prediction. |
| **Weak Areas** | Lowest avg score with `HAVING count(*) >= 3` | `MIN_ATTEMPTS_FOR_WEAK_AREA = 3` | Prevents false alarms on a single bad answer. Surfaces both weak domains and specific domain/subtopic pairs with prefilled drill links. |
| **Top Missed Keywords** | `unnest(missedKeywords)` grouped & ordered by count | `TOP_MISSED_KEYWORDS = 10` | Identifies systemic vocabulary/concept blindspots extracted by LLM & keyword evaluators. |

---

## 3. Timezone Handling
- **Detection & Persistence:** `TimezoneSync` runs on the client, checks `Intl.DateTimeFormat().resolvedOptions().timeZone`, and sets cookie `tz` (`path=/; max-age=31536000; SameSite=Lax`).
- **Cache Isolation:** `filters.tz` is part of the cache key and parameterized inside PostgreSQL (`date_trunc('day', completedAt AT TIME ZONE $tz)`).
- **Graceful Fallback:** Validated with `Intl.DateTimeFormat` on server; invalid or missing cookies fall back to `"UTC"`.

---

## 4. Cache & Invalidation Architecture
- **Per-User Tag:** `user:${userId}:analytics` ensures complete multi-tenant isolation. User A's mutations NEVER invalidate User B's cache.
- **Global Benchmark Tag:** `global:analytics-benchmarks` cached with up to 1-hour staleness to prevent thundering herds on concurrent completions.
- **Invalidation Triggers:**
  - `revalidatePracticeSessionCache`: Invalidate on practice session completion and background evaluation completion.
  - `revalidateQuestionCache`: Resolves `jobInfo.userId` $\rightarrow$ calls `revalidateAnalyticsCache(userId)`.
  - `revalidateInterviewCache`: Resolves `jobInfo.userId` $\rightarrow$ calls `revalidateAnalyticsCache(userId)`.

---

## 5. Comparative Benchmark & Privacy Rules
- **Enforcement at SQL Level:**
  ```sql
  HAVING COUNT(DISTINCT practice_sessions.userId) >= 5
  ```
- **Zero Identification:** The SQL query returns **no user IDs, no names, no session IDs, and no raw text**.
- **Suppression:** If fewer than 5 unique users have completed sessions in a domain, the platform average is `NULL` without revealing how many users exist.

---

## 6. Voice-Interview Rating Parser
- **Source Prompt Contract:** Gemini 2.5 Flash is instructed: `"Include a number rating (out of 10) in the heading for each category (e.g., 'Communication Clarity: 8/10') as well as an overall rating at the very start of the response."`
- **Pure Parser (`parseInterviewRating`):** Strips markdown markers (`*`, `_`, `#`), matches leading `Overall Rating: X/10`, falls back to mean of category headings if overall is omitted, clamps between 0.0 and 10.0, and safely returns `null` on doubt without throwing.
- **Backfill Script:** `scripts/backfill-interview-ratings.ts` defaults to `--dry-run` and requires `--apply` for opt-in execution.

---

## 7. Performance & Database Indexes

| Index | Table & Columns | Purpose |
| :--- | :--- | :--- |
| `practice_sessions_userId_status_completedAt_index` | `practice_sessions(userId, status, completedAt)` | Index scan on user's completed sessions for fast date-range filtering. |
| `questions_jobInfoId_score_index` | `questions(jobInfoId, score)` | Accelerates legacy scored question joins without seq scan. |
| `job_info_userId_index` | `job_info(userId)` | Fast lookup of user ownership on job-scoped interviews & questions. |
| `interviews_jobInfoId_index` | `interviews(jobInfoId)` | Optimizes user mock interview joins and duration summation. |

---

## 8. Extension Points for Future Modules
- **Recommendations Engine:** Read `getWeakAreas(userId, filters)` to recommend daily challenge topics matching the lowest-scoring domains and most-missed keywords.
- **Gamification & Streaks:** Query `getScoreTrend(userId, { range: "30d" })` to calculate daily active session streaks and milestone badges for readiness score milestones (e.g. 50, 75, 90).
- **Coding IDE Module:** Add a `"coding"` domain enum to `QuestionBankDomain` and reuse `getDomainStats`, `getDifficultyStats`, and `SessionAttemptTable` directly.

---

## 9. QA & Acceptance Summary Table

| Area | Test Description | Expected Result | Status |
| :--- | :--- | :--- | :--- |
| **KPI Calculations** | `npm run analytics:check` | 100% mathematical parity between PostgreSQL SQL aggregations and raw JS computations across 4 filter combinations. | **PASS** |
| **Timezone Alignment** | Date bucketing at `Asia/Kolkata` vs `UTC` | Correct daily grouping without missing attempts or Postgres positional GROUP BY errors. | **PASS** |
| **Benchmark Privacy** | Benchmark query inspect | 0 user identifiers returned; suppresses domains with < 5 distinct users. | **PASS** |
| **Benchmark Parity** | Benchmark calculation with 6 peers | Platform average matches independent JS average; renders paired bars. | **PASS** |
| **Voice Ratings** | `scripts/test-interview-rating.ts` | 9/9 assert test cases pass; tolerant of bold, headers, decimals, categories. | **PASS** |
| **Cross-User Isolation**| Querying with unauthorized user ID | Returns 0 sessions, 0 questions, null score, empty recent sessions. | **PASS** |
| **Type Safety** | `npx tsc --noEmit` | Strict mode: 0 errors across entire application. | **PASS** |
| **Lint Cleanliness** | `npm run lint` | 0 errors and 0 warnings on all new analytics/dashboard files. | **PASS** |
| **Production Build** | `npm run build` | Route `/app/dashboard` statically & dynamically compiles at 122 kB First Load JS. | **PASS** |
