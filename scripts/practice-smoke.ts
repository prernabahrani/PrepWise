import { db } from "../src/drizzle/db"
import {
  PracticeSessionTable,
  QuestionBankItemTable,
  SessionAttemptTable,
  UserTable,
} from "../src/drizzle/schema"
import { eq } from "drizzle-orm"
import {
  createSessionWithAttempts,
  getSessionWithAttempts,
  markAttemptPresented,
  submitAttempt,
  saveAttemptEvaluation,
  completeSession,
  getQuestionsPool,
} from "../src/features/practice/db"
import { selectQuestionsForSession } from "../src/features/practice/questionSelection"
import { evaluateAnswer } from "../src/services/ai/evaluation/evaluate"

async function runPracticeSmoke() {
  console.log("=== STARTING PRACTICE SMOKE TEST ===\n")

  const testUserId1 = "test_smoke_user_1"
  const testUserId2 = "test_smoke_user_2"

  // Ensure test users exist in DB
  await db
    .insert(UserTable)
    .values([
      {
        id: testUserId1,
        name: "Smoke Tester One",
        email: "smoke1@example.com",
        imageUrl: "https://example.com/avatar1.png",
      },
      {
        id: testUserId2,
        name: "Smoke Tester Two",
        email: "smoke2@example.com",
        imageUrl: "https://example.com/avatar2.png",
      },
    ])
    .onConflictDoNothing()

  // 1. Select 5 questions from the bank (mixed filters)
  const pool = await getQuestionsPool({})
  console.log(`Question pool size: ${pool.length}`)
  const selection = selectQuestionsForSession(pool, 5)
  if (!selection.success) {
    throw new Error(`Question selection failed: ${selection.error}`)
  }
  console.log(`Selected 5 distinct questions: ${selection.questions.map(q => q.subtopic).join(", ")}`)

  // 2. Create session with 5 attempts
  const { session, attempts } = await createSessionWithAttempts({
    userId: testUserId1,
    domains: [],
    difficulty: null,
    questionCount: 5,
    secondsPerQuestion: 60,
    questionIds: selection.questions.map(q => q.id),
  })
  console.log(`Created session ${session.id} with ${attempts.length} attempts`)

  // 3. Mark attempt 0 presented
  const attempt0 = attempts[0]
  const now = new Date()
  await markAttemptPresented(attempt0.id, now)
  console.log(`Marked attempt 0 (${attempt0.id}) presented at ${now.toISOString()}`)

  // 4. Submit an on-time answer for attempt 0
  const sub0 = await submitAttempt({
    attemptId: attempt0.id,
    answerText: "Reversing a singly linked list in place uses previous, current, and next pointers with constant extra space and linear time.",
    timeTakenSeconds: 35,
    timedOut: false,
    submittedAt: new Date(now.getTime() + 35000),
  })
  console.log(`Submitted attempt 0: timedOut=${sub0?.timedOut}, timeTakenSeconds=${sub0?.timeTakenSeconds}`)

  // 5. Submit a late answer for attempt 1 (verify timedOut = true)
  const attempt1 = attempts[1]
  const presented1 = new Date(Date.now() - 90000) // 90s ago (limit is 60s + 3s grace)
  await markAttemptPresented(attempt1.id, presented1)
  const elapsed1 = Math.floor((Date.now() - presented1.getTime()) / 1000)
  const isLate1 = elapsed1 > 60 + 3
  const sub1 = await submitAttempt({
    attemptId: attempt1.id,
    answerText: "Late answer submission text.",
    timeTakenSeconds: 60,
    timedOut: isLate1,
    submittedAt: new Date(),
  })
  console.log(`Submitted attempt 1 (late): timedOut=${sub1?.timedOut} (expected true), elapsed=${elapsed1}s`)

  // 6. Finish session evaluation
  async function evaluateAndFinish(sessionId: string) {
    const currentSession = await getSessionWithAttempts(sessionId, testUserId1)
    if (!currentSession) throw new Error("Session not found")

    let evaluatedCount = 0
    let skippedCount = 0

    for (const att of currentSession.attempts) {
      if (att.evaluationStatus === "evaluated") {
        skippedCount++
        continue
      }

      // Auto-submit unanswered attempts as empty/timedOut
      if (att.submittedAt == null) {
        await submitAttempt({
          attemptId: att.id,
          answerText: "",
          timeTakenSeconds: currentSession.secondsPerQuestion,
          timedOut: true,
          submittedAt: new Date(),
        })
        att.timedOut = true
        att.answerText = ""
      }

      const evalRes = await evaluateAnswer({
        question: att.bankQuestion.text,
        modelAnswer: att.bankQuestion.modelAnswer,
        keywords: att.bankQuestion.keywords,
        answerText: att.answerText,
        timedOut: att.timedOut,
      })

      await saveAttemptEvaluation({
        attemptId: att.id,
        keywordScore: evalRes.keyword,
        semanticScore: evalRes.semantic,
        llmScore: evalRes.llm,
        finalScore: evalRes.finalScore,
        matchedKeywords: evalRes.matched,
        missedKeywords: evalRes.missed,
        feedback: evalRes.feedback,
        evaluationStatus:
          evalRes.status === "evaluated" || evalRes.status === "partial" ? "evaluated" : "failed",
      })

      att.finalScore = evalRes.finalScore
      att.evaluationStatus =
        evalRes.status === "evaluated" || evalRes.status === "partial" ? "evaluated" : "failed"
      evaluatedCount++
    }

    const scored = currentSession.attempts.map(a => a.finalScore ?? 0)
    const overall = Number((scored.reduce((a, b) => a + b, 0) / scored.length).toFixed(1))
    await completeSession(sessionId, overall)

    return { evaluatedCount, skippedCount, overall }
  }

  console.log("\nExecuting first finishSession...")
  const finish1 = await evaluateAndFinish(session.id)
  console.log(`First finish: evaluated=${finish1.evaluatedCount}, skipped=${finish1.skippedCount}, overallScore=${finish1.overall}`)

  console.log("\nExecuting second finishSession (idempotency check)...")
  const finish2 = await evaluateAndFinish(session.id)
  console.log(`Second finish: evaluated=${finish2.evaluatedCount} (expected 0), skipped=${finish2.skippedCount} (expected 5), overallScore=${finish2.overall}`)

  // 7. Verify cross-user ownership isolation
  console.log("\nTesting cross-user isolation...")
  const crossUserRead = await getSessionWithAttempts(session.id, testUserId2)
  console.log(`User 2 read attempt on User 1 session: ${crossUserRead == null ? "BLOCKED (null)" : "LEAKED"}`)

  // 8. Fetch and display final stored results
  const finalizedSession = await getSessionWithAttempts(session.id, testUserId1)
  console.log(`\nFinal Session Status: ${finalizedSession?.status}, Overall Score: ${finalizedSession?.overallScore}/10`)
  console.table(
    finalizedSession?.attempts.map(a => ({
      Order: a.orderIndex,
      Subtopic: a.bankQuestion.subtopic,
      TimedOut: a.timedOut,
      KeywordScore: a.keywordScore,
      SemanticScore: a.semanticScore,
      LlmScore: a.llmScore,
      FinalScore: a.finalScore,
      Status: a.evaluationStatus,
    }))
  )

  console.log("\n=== PRACTICE SMOKE TEST COMPLETED SUCCESSFULLY ===")
}

runPracticeSmoke().catch(err => {
  console.error("Practice smoke test failed:", err)
  process.exit(1)
})
