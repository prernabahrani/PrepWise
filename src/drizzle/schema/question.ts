import { index, pgTable, real, text, uuid, varchar } from "drizzle-orm/pg-core"
import { createdAt, id, updatedAt } from "../schemaHelpers"
import { relations } from "drizzle-orm"
import { JobInfoTable } from "./jobInfo"
import { questionDifficultyEnum } from "./questionDifficulty"

export {
  questionDifficulties,
  questionDifficultyEnum,
  type QuestionDifficulty,
} from "./questionDifficulty"

export const QuestionTable = pgTable(
  "questions",
  {
    id,
    jobInfoId: uuid()
      .references(() => JobInfoTable.id, { onDelete: "cascade" })
      .notNull(),
    text: varchar().notNull(),
    difficulty: questionDifficultyEnum().notNull(),
    answer: text(),
    feedback: text(),
    score: real(),
    createdAt,
    updatedAt,
  },
  table => [
    index("questions_jobInfoId_score_index").on(
      table.jobInfoId,
      table.score
    ),
  ]
)

export const questionsRelations = relations(QuestionTable, ({ one }) => ({
  jobInfo: one(JobInfoTable, {
    fields: [QuestionTable.jobInfoId],
    references: [JobInfoTable.id],
  }),
}))
