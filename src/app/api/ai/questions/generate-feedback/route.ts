import { db } from "@/drizzle/db"
import { QuestionTable } from "@/drizzle/schema"
import { getJobInfoIdTag } from "@/features/jobInfos/dbCache"
import { getQuestionIdTag } from "@/features/questions/dbCache"
import { generateAiQuestionFeedback } from "@/services/ai/questions"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"
import { eq } from "drizzle-orm"
import { cacheTag } from "next/dist/server/use-cache/cache-tag"
import z from "zod"

import { updateQuestion } from "@/features/questions/db"

const schema = z.object({
  prompt: z.string().min(1).max(4000),
  questionId: z.string().min(1),
})

export async function POST(req: Request) {
  const body = await req.json()
  const result = schema.safeParse(body)

  if (!result.success) {
    return new Response("Error generating your feedback", { status: 400 })
  }

  const { prompt: answer, questionId } = result.data
  const { userId } = await getCurrentUser()

  if (userId == null) {
    return new Response("You are not logged in", { status: 401 })
  }

  const question = await getQuestion(questionId, userId)
  if (question == null) {
    return new Response("You do not have permission to do this", {
      status: 403,
    })
  }

  const res = generateAiQuestionFeedback({
    question: question.text,
    answer,
    onFinish: async ({ text }) => {
      try {
        const match = text.match(/SCORE:\s*([0-9]+(?:\.[0-9]+)?)\s*\/\s*10/i)
        let score: number | null = null
        if (match) {
          const parsed = parseFloat(match[1])
          if (!isNaN(parsed)) {
            score = Math.min(10, Math.max(0, Number(parsed.toFixed(1))))
          }
        }
        await updateQuestion(questionId, {
          answer,
          feedback: text,
          score,
        })
      } catch (err) {
        console.error("Failed to persist question feedback/score:", err)
      }
    },
  })

  return res.toDataStreamResponse({ sendUsage: false })
}

async function getQuestion(id: string, userId: string) {
  "use cache"
  cacheTag(getQuestionIdTag(id))

  const question = await db.query.QuestionTable.findFirst({
    where: eq(QuestionTable.id, id),
    with: { jobInfo: { columns: { id: true, userId: true } } },
  })

  if (question == null) return null
  cacheTag(getJobInfoIdTag(question.jobInfo.id))

  if (question.jobInfo.userId !== userId) return null
  return question
}
