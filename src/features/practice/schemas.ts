import { z } from "zod"
import { questionBankDomains } from "@/drizzle/schema/questionBankEnums"
import { questionDifficulties } from "@/drizzle/schema/questionDifficulty"
import { MAX_ANSWER_CHARS } from "@/services/ai/evaluation/config"

export const practiceSessionSetupSchema = z.object({
  domains: z.union([
    z.array(z.enum(questionBankDomains)).min(1),
    z.literal("mixed"),
  ]),
  difficulty: z.union([
    z.enum(questionDifficulties),
    z.literal("mixed"),
  ]),
  questionCount: z.union([z.literal(5), z.literal(10)]),
  secondsPerQuestion: z.union([
    z.literal(60),
    z.literal(120),
    z.literal(180),
    z.literal(300),
  ]),
})

export type PracticeSessionSetupInput = z.infer<typeof practiceSessionSetupSchema>

export const submitAttemptSchema = z.object({
  sessionId: z.string().uuid(),
  attemptId: z.string().uuid(),
  answerText: z.string().max(MAX_ANSWER_CHARS),
})

export type SubmitAttemptInput = z.infer<typeof submitAttemptSchema>
