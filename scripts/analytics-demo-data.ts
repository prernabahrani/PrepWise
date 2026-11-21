import { db } from "@/drizzle/db"
import {
  InterviewTable,
  JobInfoTable,
  PracticeSessionTable,
  QuestionBankDomain,
  questionBankDomains,
  QuestionBankItemTable,
  QuestionDifficulty,
  QuestionTable,
  SessionAttemptTable,
  UserTable,
} from "@/drizzle/schema"
import { eq, inArray } from "drizzle-orm"
import fs from "fs"
import path from "path"

const TRACK_FILE = path.resolve(process.cwd(), ".analytics-demo-ids.json")

interface TrackedIds {
  practiceSessionIds: string[]
  sessionAttemptIds: string[]
  jobInfoIds: string[]
  questionIds: string[]
  interviewIds: string[]
  userIds: string[]
}

function loadTrackedIds(): TrackedIds {
  if (fs.existsSync(TRACK_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(TRACK_FILE, "utf-8"))
    } catch {
      // Fallback to empty
    }
  }
  return {
    practiceSessionIds: [],
    sessionAttemptIds: [],
    jobInfoIds: [],
    questionIds: [],
    interviewIds: [],
    userIds: [],
  }
}

function saveTrackedIds(data: TrackedIds) {
  fs.writeFileSync(TRACK_FILE, JSON.stringify(data, null, 2), "utf-8")
}

async function cleanup() {
  const tracked = loadTrackedIds()
  console.log("Cleaning up previously generated demo records...")

  if (tracked.sessionAttemptIds.length > 0) {
    await db
      .delete(SessionAttemptTable)
      .where(inArray(SessionAttemptTable.id, tracked.sessionAttemptIds))
  }
  if (tracked.practiceSessionIds.length > 0) {
    await db
      .delete(PracticeSessionTable)
      .where(inArray(PracticeSessionTable.id, tracked.practiceSessionIds))
  }
  if (tracked.questionIds.length > 0) {
    await db
      .delete(QuestionTable)
      .where(inArray(QuestionTable.id, tracked.questionIds))
  }
  if (tracked.interviewIds.length > 0) {
    await db
      .delete(InterviewTable)
      .where(inArray(InterviewTable.id, tracked.interviewIds))
  }
  if (tracked.jobInfoIds.length > 0) {
    await db
      .delete(JobInfoTable)
      .where(inArray(JobInfoTable.id, tracked.jobInfoIds))
  }
  if (tracked.userIds.length > 0) {
    await db
      .delete(UserTable)
      .where(inArray(UserTable.id, tracked.userIds))
  }

  if (fs.existsSync(TRACK_FILE)) {
    fs.unlinkSync(TRACK_FILE)
  }
  console.log("Cleanup complete. All demo records removed.")
}

async function createSessionsForUser(
  userId: string,
  bankQuestions: (typeof QuestionBankItemTable.$inferSelect)[],
  tracked: TrackedIds,
  weeksCount: number = 6
) {
  const now = Date.now()
  const sessionsToCreate = 14 // ~2-3 sessions per week over 6 weeks

  for (let sIdx = 0; sIdx < sessionsToCreate; sIdx++) {
    // Spread completion times over past 6 weeks
    const daysAgo = Math.floor((sIdx / sessionsToCreate) * (weeksCount * 7))
    const sessionDate = new Date(now - daysAgo * 24 * 60 * 60 * 1000 - (sIdx * 3600000))
    const qCount = sIdx % 3 === 0 ? 10 : 5
    const secondsPerQuestion = 120

    // Pick a subset of domains or mixed
    const domainSubset: QuestionBankDomain[] =
      sIdx % 4 === 0
        ? [] // mixed
        : [questionBankDomains[sIdx % questionBankDomains.length]]

    // Create session
    const [session] = await db
      .insert(PracticeSessionTable)
      .values({
        userId,
        domains: domainSubset,
        difficulty: (["easy", "medium", "hard"] as QuestionDifficulty[])[sIdx % 3],
        questionCount: qCount,
        secondsPerQuestion,
        status: "completed",
        startedAt: new Date(sessionDate.getTime() - qCount * secondsPerQuestion * 1000),
        completedAt: sessionDate,
        overallScore: 0, // updated after attempts
      })
      .returning()

    tracked.practiceSessionIds.push(session.id)

    // Select distinct questions from bank
    const candidatePool =
      domainSubset.length > 0
        ? bankQuestions.filter(q => domainSubset.includes(q.domain))
        : bankQuestions

    const selectedQuestions = candidatePool
      .slice(0, qCount)
      .concat(bankQuestions.slice(0, Math.max(0, qCount - candidatePool.length)))

    const attemptScores: number[] = []

    for (let qIdx = 0; qIdx < qCount; qIdx++) {
      const bq = selectedQuestions[qIdx % selectedQuestions.length]
      const isTimedOut = qIdx === qCount - 1 && sIdx % 4 === 0 // occasional timeout
      const hasAnswer = !isTimedOut && (sIdx + qIdx) % 7 !== 0

      let finalScore = 0
      let keywordScore = 0
      let semanticScore = 0
      let llmScore = 0
      let matched: string[] = []
      let missed: string[] = bq.keywords

      if (hasAnswer) {
        // Generate realistic scores between 4.0 and 9.5
        const base = 5.0 + ((sIdx + qIdx * 3) % 45) / 10
        finalScore = Number(Math.min(10, Math.max(2, base)).toFixed(1))
        keywordScore = Number((finalScore * 0.9).toFixed(1))
        semanticScore = Number((finalScore * 1.05).toFixed(1))
        llmScore = Number(finalScore.toFixed(1))

        const matchCount = Math.floor((finalScore / 10) * bq.keywords.length)
        matched = bq.keywords.slice(0, matchCount)
        missed = bq.keywords.slice(matchCount)
      }

      attemptScores.push(finalScore)

      const timeTaken = isTimedOut
        ? secondsPerQuestion
        : Math.min(secondsPerQuestion - 10, 30 + ((sIdx * 17 + qIdx * 11) % 70))

      const [attempt] = await db
        .insert(SessionAttemptTable)
        .values({
          sessionId: session.id,
          bankQuestionId: bq.id,
          orderIndex: qIdx,
          presentedAt: new Date(session.startedAt.getTime() + qIdx * secondsPerQuestion * 1000),
          submittedAt: new Date(session.startedAt.getTime() + (qIdx * secondsPerQuestion + timeTaken) * 1000),
          answerText: hasAnswer ? `Detailed explanation demonstrating understanding of ${bq.subtopic} and core mechanisms.` : "",
          timeTakenSeconds: timeTaken,
          timedOut: isTimedOut,
          keywordScore,
          semanticScore,
          llmScore,
          finalScore,
          matchedKeywords: matched,
          missedKeywords: missed,
          feedback: hasAnswer ? "Clear conceptual explanation covering key mechanisms." : "No answer provided.",
          evaluationStatus: "evaluated",
        })
        .returning()

      tracked.sessionAttemptIds.push(attempt.id)
    }

    const meanScore = Number(
      (attemptScores.reduce((a, b) => a + b, 0) / attemptScores.length).toFixed(1)
    )

    await db
      .update(PracticeSessionTable)
      .set({ overallScore: meanScore })
      .where(eq(PracticeSessionTable.id, session.id))
  }
}

async function main() {
  const args = process.argv.slice(2)

  if (args.includes("--cleanup")) {
    await cleanup()
    process.exit(0)
  }

  let userId = ""
  const userIdx = args.indexOf("--user")
  if (userIdx !== -1 && args[userIdx + 1]) {
    userId = args[userIdx + 1]
  } else {
    const candidate = args.find(a => !a.startsWith("--"))
    if (candidate) userId = candidate
  }

  if (!userId) {
    console.error("Error: Please provide --user <userId>")
    console.error("Usage: npm run analytics:demo -- --user <users.id> [--with-peers]")
    process.exit(1)
  }

  const withPeers = args.includes("--with-peers")

  // Verify target user exists
  const existingUser = await db.query.UserTable.findFirst({
    where: eq(UserTable.id, userId),
  })
  if (!existingUser) {
    console.error(`Error: User with id '${userId}' not found in database.`)
    process.exit(1)
  }

  const bankQuestions = await db.query.QuestionBankItemTable.findMany({
    where: eq(QuestionBankItemTable.isActive, true),
  })
  if (bankQuestions.length === 0) {
    console.error("Error: No active bank questions found. Please run npm run db:seed first.")
    process.exit(1)
  }

  const tracked = loadTrackedIds()

  console.log(`Generating ~6 weeks of practice data for user ${userId}...`)
  await createSessionsForUser(userId, bankQuestions, tracked, 6)

  // Create legacy AI questions under a jobInfo for the user
  const [jobInfo] = await db
    .insert(JobInfoTable)
    .values({
      userId,
      name: "Full Stack Engineer (Demo)",
      title: "Senior Full Stack Engineer",
      experienceLevel: "senior",
      description: "React, Next.js, TypeScript, PostgreSQL",
    })
    .returning()
  tracked.jobInfoIds.push(jobInfo.id)

  const legacyDifficulties: QuestionDifficulty[] = ["easy", "medium", "hard", "medium"]
  for (let i = 0; i < 4; i++) {
    const score = Number((6.0 + i * 0.8).toFixed(1))
    const daysAgo = (i + 1) * 7
    const qDate = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000)

    const [q] = await db
      .insert(QuestionTable)
      .values({
        jobInfoId: jobInfo.id,
        text: `Explain architectural tradeoffs in distributed caching for system ${i + 1}`,
        difficulty: legacyDifficulties[i],
        answer: "Uses Redis cluster with consistent hashing and write-through caching.",
        feedback: "Solid architectural answer with good trade-off analysis.",
        score,
        createdAt: qDate,
        updatedAt: qDate,
      })
      .returning()
    tracked.questionIds.push(q.id)
  }

  // Create 2 mock interviews
  for (let i = 0; i < 2; i++) {
    const daysAgo = (i + 2) * 10
    const [interview] = await db
      .insert(InterviewTable)
      .values({
        jobInfoId: jobInfo.id,
        duration: i === 0 ? "00:15:30" : "00:22:45",
        feedback: "Good technical delivery and pacing throughout the discussion.",
        createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
        updatedAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
      })
      .returning()
    tracked.interviewIds.push(interview.id)
  }

  // Create peer users if --with-peers requested
  if (withPeers) {
    console.log("Generating 6 fake peer users for benchmark testing...")
    for (let pIdx = 1; pIdx <= 6; pIdx++) {
      const peerId = `fake_benchmark_peer_${pIdx}_${Date.now()}`
      const [peerUser] = await db
        .insert(UserTable)
        .values({
          id: peerId,
          email: `peer_${pIdx}_${Date.now()}@benchmark.test`,
          name: `Benchmark Peer ${pIdx}`,
          imageUrl: "https://example.com/avatar.png",
        })
        .returning()
      tracked.userIds.push(peerUser.id)

      await createSessionsForUser(peerUser.id, bankQuestions, tracked, 6)
    }
  }

  saveTrackedIds(tracked)
  console.log(`Demo data creation complete! Tracked ${tracked.practiceSessionIds.length} sessions, ${tracked.sessionAttemptIds.length} attempts in ${TRACK_FILE}`)
}

main().catch(err => {
  console.error("Error generating demo data:", err)
  process.exit(1)
})
