import { relations } from "drizzle-orm"
import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core"
import { createdAt, id, updatedAt } from "../schemaHelpers"
import { PracticeSessionTable } from "./practiceSession"
import { QuestionBankItemTable } from "./questionBankItem"

export const sessionAttemptEvaluationStatuses = [
  "pending",
  "evaluated",
  "failed",
] as const
export type SessionAttemptEvaluationStatus =
  (typeof sessionAttemptEvaluationStatuses)[number]
export const sessionAttemptEvaluationStatusEnum = pgEnum(
  "session_attempts_evaluation_status",
  sessionAttemptEvaluationStatuses
)

export const SessionAttemptTable = pgTable(
  "session_attempts",
  {
    id,
    sessionId: uuid()
      .references(() => PracticeSessionTable.id, { onDelete: "cascade" })
      .notNull(),
    // restrict: attempts are scored history; deleting a bank item would orphan or rewrite completed session results
    bankQuestionId: uuid()
      .references(() => QuestionBankItemTable.id, { onDelete: "restrict" })
      .notNull(),
    orderIndex: integer().notNull(),
    presentedAt: timestamp({ withTimezone: true }),
    submittedAt: timestamp({ withTimezone: true }),
    answerText: text(),
    timeTakenSeconds: integer(),
    timedOut: boolean().notNull().default(false),
    keywordScore: real(),
    semanticScore: real(),
    llmScore: real(),
    finalScore: real(),
    matchedKeywords: text().array().notNull().default([]),
    missedKeywords: text().array().notNull().default([]),
    feedback: text(),
    evaluationStatus: sessionAttemptEvaluationStatusEnum()
      .notNull()
      .default("pending"),
    createdAt,
    updatedAt,
  },
  table => [
    unique("session_attempts_sessionId_orderIndex_unique").on(
      table.sessionId,
      table.orderIndex
    ),
    unique("session_attempts_sessionId_bankQuestionId_unique").on(
      table.sessionId,
      table.bankQuestionId
    ),
  ]
)

export const sessionAttemptRelations = relations(
  SessionAttemptTable,
  ({ one }) => ({
    session: one(PracticeSessionTable, {
      fields: [SessionAttemptTable.sessionId],
      references: [PracticeSessionTable.id],
    }),
    bankQuestion: one(QuestionBankItemTable, {
      fields: [SessionAttemptTable.bankQuestionId],
      references: [QuestionBankItemTable.id],
    }),
  })
)
