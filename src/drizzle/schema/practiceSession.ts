import { relations } from "drizzle-orm"
import {
  index,
  integer,
  pgEnum,
  pgTable,
  real,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core"
import { createdAt, id, updatedAt } from "../schemaHelpers"
import { questionBankDomainEnum } from "./questionBankEnums"
import { questionDifficultyEnum } from "./questionDifficulty"
import { UserTable } from "./user"
import { SessionAttemptTable } from "./sessionAttempt"

export const practiceSessionStatuses = [
  "in_progress",
  "completed",
  "abandoned",
] as const
export type PracticeSessionStatus = (typeof practiceSessionStatuses)[number]
export const practiceSessionStatusEnum = pgEnum(
  "practice_sessions_status",
  practiceSessionStatuses
)

export const PracticeSessionTable = pgTable(
  "practice_sessions",
  {
    id,
    userId: varchar()
      .references(() => UserTable.id, { onDelete: "cascade" })
      .notNull(),
    // empty array = mixed (all domains)
    domains: questionBankDomainEnum().array().notNull().default([]),
    // null difficulty = mixed (all difficulties)
    difficulty: questionDifficultyEnum(),
    questionCount: integer().notNull(),
    secondsPerQuestion: integer().notNull(),
    status: practiceSessionStatusEnum().notNull().default("in_progress"),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp({ withTimezone: true }),
    overallScore: real(),
    createdAt,
    updatedAt,
  },
  table => [
    index("practice_sessions_userId_startedAt_index").on(
      table.userId,
      table.startedAt
    ),
    index("practice_sessions_userId_status_index").on(
      table.userId,
      table.status
    ),
    index("practice_sessions_userId_status_completedAt_index").on(
      table.userId,
      table.status,
      table.completedAt
    ),
  ]
)

export const practiceSessionRelations = relations(
  PracticeSessionTable,
  ({ one, many }) => ({
    user: one(UserTable, {
      fields: [PracticeSessionTable.userId],
      references: [UserTable.id],
    }),
    attempts: many(SessionAttemptTable),
  })
)
