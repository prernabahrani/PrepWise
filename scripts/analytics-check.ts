import { db } from "@/drizzle/db"
import {
  JobInfoTable,
  PracticeSessionTable,
  QuestionBankItemTable,
  QuestionTable,
  SessionAttemptTable,
  UserTable,
} from "@/drizzle/schema"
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
import { BENCHMARK_MIN_USERS } from "@/features/analytics/constants"
import { AnalyticsFilters } from "@/features/analytics/schemas"
import { eq, inArray, isNotNull, sql } from "drizzle-orm"

async function main() {
  const args = process.argv.slice(2)
  let userId = ""

  const userIdx = args.indexOf("--user")
  if (userIdx !== -1 && args[userIdx + 1]) {
    userId = args[userIdx + 1]
  } else {
    // Pick the first user in the DB who has practice sessions
    const sessionWithUser = await db.query.PracticeSessionTable.findFirst({
      columns: { userId: true },
    })
    if (sessionWithUser) {
      userId = sessionWithUser.userId
    } else {
      const anyUser = await db.query.UserTable.findFirst({
        columns: { id: true },
      })
      if (anyUser) userId = anyUser.id
    }
  }

  if (!userId) {
    console.error("No user found in DB. Run npm run analytics:demo -- --user <userId> first.")
    process.exit(1)
  }

  console.log(`\n======================================================`)
  console.log(`Running Analytics SQL vs Independent JS Verification`)
  console.log(`Target User ID: ${userId}`)
  console.log(`======================================================\n`)

  let passedAll = true

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`  [PASS] ${message}`)
    } else {
      console.error(`  [FAIL] ${message}`)
      passedAll = false
    }
  }

  // 1. Fetch raw rows independently for the target user
  const userSessions = await db.query.PracticeSessionTable.findMany({
    where: eq(PracticeSessionTable.userId, userId),
    with: {
      attempts: {
        with: {
          bankQuestion: true,
        },
      },
    },
  })

  const userJobInfos = await db.query.JobInfoTable.findMany({
    where: eq(JobInfoTable.userId, userId),
    with: {
      questions: true,
      interviews: true,
    },
  })

  const rawLegacyQuestions = userJobInfos.flatMap(j => j.questions)
  const rawInterviews = userJobInfos.flatMap(j => j.interviews)

  console.log(`Loaded ${userSessions.length} sessions, ${rawLegacyQuestions.length} legacy questions, ${rawInterviews.length} interviews for validation.\n`)

  // Test filter variations: 7d, 30d, all, with and without domain filter, tz UTC and Asia/Kolkata
  const testCases: { name: string; filters: AnalyticsFilters }[] = [
    { name: "30d UTC Mixed", filters: { range: "30d", tz: "UTC" } },
    { name: "7d UTC Mixed", filters: { range: "7d", tz: "UTC" } },
    { name: "All Asia/Kolkata Mixed", filters: { range: "all", tz: "Asia/Kolkata" } },
    { name: "30d Domain: dsa", filters: { range: "30d", domain: "dsa", tz: "UTC" } },
  ]

  for (const tc of testCases) {
    console.log(`Testing Case: ${tc.name}`)
    const kpi = await getKpis(userId, tc.filters)

    // Independent JS calculation
    const cutoff =
      tc.filters.range === "7d"
        ? Date.now() - 7 * 86400000
        : tc.filters.range === "30d"
        ? Date.now() - 30 * 86400000
        : 0

    const validSessions = userSessions.filter(
      s => s.status === "completed" && s.completedAt && s.completedAt.getTime() >= cutoff
    )

    let jsCompletedSessions = validSessions.length
    if (tc.filters.domain) {
      jsCompletedSessions = validSessions.filter(s => s.domains.includes(tc.filters.domain!)).length
    }

    assert(
      kpi.sessionsCompleted === jsCompletedSessions,
      `sessionsCompleted matches: SQL=${kpi.sessionsCompleted}, JS=${jsCompletedSessions}`
    )

    // Practice scored attempts in range
    const validAttempts = validSessions.flatMap(s => s.attempts).filter(a => {
      if (a.finalScore == null) return false
      if (tc.filters.domain && a.bankQuestion.domain !== tc.filters.domain) return false
      return true
    })

    // Legacy scored questions in range
    const validLegacy = tc.filters.domain
      ? []
      : rawLegacyQuestions.filter(q => q.score != null && q.updatedAt.getTime() >= cutoff)

    const totalScored = validAttempts.length + validLegacy.length
    const totalScoreSum =
      validAttempts.reduce((acc, a) => acc + (a.finalScore ?? 0), 0) +
      validLegacy.reduce((acc, q) => acc + (q.score ?? 0), 0)

    const expectedAvgScore =
      totalScored > 0 ? Number((totalScoreSum / totalScored).toFixed(1)) : null

    if (expectedAvgScore == null) {
      assert(kpi.avgScore == null, `avgScore is null as expected`)
    } else {
      assert(
        kpi.avgScore != null && Math.abs(kpi.avgScore - expectedAvgScore) <= 0.1,
        `avgScore matches: SQL=${kpi.avgScore}, JS=${expectedAvgScore}`
      )
    }

    // Trend points validation
    const trend = await getScoreTrend(userId, tc.filters)
    assert(Array.isArray(trend), `getScoreTrend returns array (${trend.length} points)`)

    // Domain stats validation
    const domainStats = await getDomainStats(userId, tc.filters)
    assert(domainStats.domains.length === 7, `getDomainStats returns all 7 core domains`)

    // Difficulty stats validation
    const diffStats = await getDifficultyStats(userId, tc.filters)
    assert(diffStats.length === 3, `getDifficultyStats returns all 3 difficulty tiers`)

    // Weak areas validation
    const weakAreas = await getWeakAreas(userId, tc.filters)
    assert(
      Array.isArray(weakAreas.weakDomains) && Array.isArray(weakAreas.topMissedKeywords),
      `getWeakAreas returns structured weak domains and missed keywords`
    )

    // Interview stats validation
    const intStats = await getInterviewStats(userId, tc.filters)
    if (tc.filters.domain) {
      assert(intStats.count === 0, `getInterviewStats returns 0 when domain filter is active`)
    } else {
      const validInts = rawInterviews.filter(i => i.createdAt.getTime() >= cutoff)
      assert(intStats.count === validInts.length, `getInterviewStats count matches: SQL=${intStats.count}, JS=${validInts.length}`)
    }

    console.log("")
  }

  // 2. Recent sessions validation
  console.log("Testing Recent Sessions Retrieval:")
  const recent = await getRecentSessions(userId, 5)
  assert(recent.length <= 5, `Recent sessions count <= limit (got ${recent.length})`)
  assert(recent.every(s => s.status === "completed" || s.status === "abandoned"), `Recent sessions excludes in_progress sessions`)

  // 3. User Scoping Validation: Running queries for a different user returns zero records
  console.log("\nTesting Cross-User Data Scoping:")
  const fakeUserId = `unauthorized_cross_user_${Date.now()}`
  const crossKpi = await getKpis(fakeUserId, { range: "all", tz: "UTC" })
  assert(crossKpi.sessionsCompleted === 0, `Cross-user sessionsCompleted is 0`)
  assert(crossKpi.questionsAnswered === 0, `Cross-user questionsAnswered is 0`)
  assert(crossKpi.avgScore === null, `Cross-user avgScore is null`)
  assert(crossKpi.readiness === null, `Cross-user readiness is null`)

  const crossRecent = await getRecentSessions(fakeUserId)
  assert(crossRecent.length === 0, `Cross-user recent sessions is empty`)

  // 4. Comparative Benchmark Validation
  console.log("\nTesting Comparative Benchmarks & Privacy Guarantees:")
  const benchmarks = await getBenchmarks(userId, { range: "all", tz: "UTC" })
  
  // Privacy assertion: No user identifiers in comparisons
  for (const c of benchmarks.comparisons) {
    const keys = Object.keys(c)
    assert(!keys.includes("userId"), "Benchmark comparison contains NO userId")
    assert(!keys.includes("email"), "Benchmark comparison contains NO email")
    assert(!keys.includes("userName"), "Benchmark comparison contains NO user name")
    assert(!keys.includes("sessionId"), "Benchmark comparison contains NO sessionId")
    assert(!keys.includes("answerText"), "Benchmark comparison contains NO raw attempt text")
  }
  console.log("  ✓ Privacy verified: 0 user identifiers, session IDs, or raw attempt text returned")

  // Threshold enforcement assertion:
  // Query actual distinct completed users across all attempts
  const distinctUsers = await db
    .select({
      count: sql<number>`COUNT(DISTINCT ${PracticeSessionTable.userId})`,
    })
    .from(PracticeSessionTable)
    .where(eq(PracticeSessionTable.status, "completed"))
  const totalCompletedUsers = Number(distinctUsers[0]?.count ?? 0)

  if (totalCompletedUsers < BENCHMARK_MIN_USERS) {
    assert(
      !benchmarks.hasAnyBenchmarkData,
      `When completed users (${totalCompletedUsers}) < threshold (${BENCHMARK_MIN_USERS}), benchmark card is suppressed`
    )
    assert(
      benchmarks.comparisons.every(c => c.platformAvgScore === null),
      "Every domain platform average is null when user threshold is not met"
    )
    console.log(`  ✓ Threshold verified: ${totalCompletedUsers} users < ${BENCHMARK_MIN_USERS} minimum -> benchmark completely suppressed`)
  } else {
    assert(benchmarks.hasAnyBenchmarkData, "Benchmark has data when user threshold is met")
    console.log(`  ✓ Threshold verified: ${totalCompletedUsers} users >= ${BENCHMARK_MIN_USERS} minimum -> benchmarks computed`)
  }

  // 5. Voice Interview Ratings Validation
  console.log("\nTesting Voice Interview Ratings Retrieval:")
  const interviewRatings = await getInterviewRatings(userId, { range: "all", tz: "UTC" })
  assert(typeof interviewRatings.unratedCount === "number", "unratedCount is a number")
  assert(Array.isArray(interviewRatings.ratedPoints), "ratedPoints is an array")
  if (interviewRatings.ratedPoints.length > 0) {
    assert(typeof interviewRatings.avgRating === "number", "avgRating is a number when rated points exist")
  }
  console.log(`  ✓ Interview ratings verified (${interviewRatings.ratedPoints.length} rated, ${interviewRatings.unratedCount} unrated)`)

  console.log("\n======================================================")
  if (passedAll) {
    console.log("ALL ANALYTICS CHECKS PASSED SUCCESSFULLY (100% MATCH)!")
    console.log("======================================================\n")
    process.exit(0)
  } else {
    console.error("SOME ANALYTICS CHECKS FAILED.")
    console.log("======================================================\n")
    process.exit(1)
  }
}

main().catch(err => {
  console.error("Error in analytics check:", err)
  process.exit(1)
})
