import { pgEnum } from "drizzle-orm/pg-core"

export const questionDifficulties = ["easy", "medium", "hard"] as const
export type QuestionDifficulty = (typeof questionDifficulties)[number]
export const questionDifficultyEnum = pgEnum(
  "questions_question_difficulty",
  questionDifficulties
)
