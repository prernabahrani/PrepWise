import { index, pgTable, real, uuid, varchar } from "drizzle-orm/pg-core"
import { createdAt, id, updatedAt } from "../schemaHelpers"
import { JobInfoTable } from "./jobInfo"
import { relations } from "drizzle-orm/relations"

export const InterviewTable = pgTable(
  "interviews",
  {
    id,
    jobInfoId: uuid()
      .references(() => JobInfoTable.id, { onDelete: "cascade" })
      .notNull(),
    duration: varchar().notNull(),
    humeChatId: varchar(),
    feedback: varchar(),
    rating: real(),
    createdAt,
    updatedAt,
  },
  table => [index("interviews_jobInfoId_index").on(table.jobInfoId)]
)

export const interviewRelations = relations(InterviewTable, ({ one }) => ({
  jobInfo: one(JobInfoTable, {
    fields: [InterviewTable.jobInfoId],
    references: [JobInfoTable.id],
  }),
}))
