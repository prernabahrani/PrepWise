import { pgEnum } from "drizzle-orm/pg-core"

export const questionBankDomains = [
  "dsa",
  "algorithms",
  "os",
  "dbms",
  "networks",
  "oop",
  "hr",
] as const
export type QuestionBankDomain = (typeof questionBankDomains)[number]
export const questionBankDomainEnum = pgEnum(
  "question_bank_items_domain",
  questionBankDomains
)

export const questionBankTypes = ["technical", "hr"] as const
export type QuestionBankType = (typeof questionBankTypes)[number]
export const questionBankTypeEnum = pgEnum(
  "question_bank_items_type",
  questionBankTypes
)
