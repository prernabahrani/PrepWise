import { z } from "zod"
import { questionBankDomains } from "@/drizzle/schema/questionBankEnums"
import { DATE_RANGES } from "./constants"

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export const analyticsFilterSchema = z.object({
  range: z.enum(DATE_RANGES).catch("30d").default("30d"),
  domain: z.enum(questionBankDomains).optional().catch(undefined),
  tz: z
    .string()
    .catch("UTC")
    .default("UTC")
    .transform(val => (isValidTimeZone(val) ? val : "UTC")),
})

export type AnalyticsFilterInput = z.input<typeof analyticsFilterSchema>
export type AnalyticsFilters = z.output<typeof analyticsFilterSchema>
