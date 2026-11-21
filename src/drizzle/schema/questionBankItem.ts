import { relations } from "drizzle-orm"
import {
  boolean,
  index,
  pgTable,
  text,
  varchar,
} from "drizzle-orm/pg-core"
import { createdAt, id, updatedAt } from "../schemaHelpers"
import {
  questionBankDomainEnum,
  questionBankTypeEnum,
} from "./questionBankEnums"
import { questionDifficultyEnum } from "./questionDifficulty"
import { UserTable } from "./user"
import { SessionAttemptTable } from "./sessionAttempt"

export {
  questionBankDomains,
  questionBankDomainEnum,
  questionBankTypes,
  questionBankTypeEnum,
  type QuestionBankDomain,
  type QuestionBankType,
} from "./questionBankEnums"

export const QuestionBankItemTable = pgTable(
  "question_bank_items",
  {
    id,
    domain: questionBankDomainEnum().notNull(),
    type: questionBankTypeEnum().notNull(),
    difficulty: questionDifficultyEnum().notNull(),
    subtopic: varchar().notNull(),
    text: text().notNull(),
    modelAnswer: text().notNull(),
    keywords: text().array().notNull().default([]),
    isActive: boolean().notNull().default(true),
    createdBy: varchar().references(() => UserTable.id, { onDelete: "set null" }),
    seedKey: varchar().unique(),
    createdAt,
    updatedAt,
  },
  table => [
    index("question_bank_items_domain_difficulty_isActive_index").on(
      table.domain,
      table.difficulty,
      table.isActive
    ),
  ]
)

export const questionBankItemRelations = relations(
  QuestionBankItemTable,
  ({ one, many }) => ({
    createdByUser: one(UserTable, {
      fields: [QuestionBankItemTable.createdBy],
      references: [UserTable.id],
    }),
    attempts: many(SessionAttemptTable),
  })
)
