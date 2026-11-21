import { z } from "zod"
import { questionBankDomains, questionBankTypes } from "../schema/questionBankEnums"
import { questionDifficulties } from "../schema/questionDifficulty"

const MIN_MODEL_ANSWER_WORDS = 80
const MAX_MODEL_ANSWER_WORDS = 180
const MIN_KEYWORDS = 5
const MAX_KEYWORDS = 8

function wordCount(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length
}

const keywordSchema = z
  .string()
  .trim()
  .min(1, "keyword must be non-empty")
  .refine(value => value === value.toLowerCase(), {
    message: "keyword must be lowercase",
  })
  .refine(value => !["data", "system"].includes(value), {
    message: "keyword is too generic",
  })

export const questionBankItemSeedSchema = z
  .object({
    seedKey: z.string().trim().min(1),
    domain: z.enum(questionBankDomains),
    type: z.enum(questionBankTypes),
    difficulty: z.enum(questionDifficulties),
    subtopic: z.string().trim().min(1),
    text: z.string().trim().min(1),
    modelAnswer: z.string().trim().min(1),
    keywords: z.array(keywordSchema).min(MIN_KEYWORDS).max(MAX_KEYWORDS),
  })
  .superRefine((item, ctx) => {
    const words = wordCount(item.modelAnswer)
    if (words < MIN_MODEL_ANSWER_WORDS || words > MAX_MODEL_ANSWER_WORDS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["modelAnswer"],
        message: `modelAnswer must be ${MIN_MODEL_ANSWER_WORDS}-${MAX_MODEL_ANSWER_WORDS} words (got ${words})`,
      })
    }

    const seen = new Set<string>()
    for (const [index, keyword] of item.keywords.entries()) {
      if (seen.has(keyword)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["keywords", index],
          message: `duplicate keyword "${keyword}"`,
        })
      }
      seen.add(keyword)

      const answer = item.modelAnswer.toLowerCase()
      if (!answer.includes(keyword)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["keywords", index],
          message: `keyword "${keyword}" must appear as a word or stem in modelAnswer`,
        })
      }
    }

    if (item.domain === "hr" && item.type !== "hr") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["type"],
        message: 'hr domain items must have type "hr"',
      })
    }
    if (item.domain !== "hr" && item.type !== "technical") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["type"],
        message: 'non-hr domain items must have type "technical"',
      })
    }
  })

export type QuestionBankSeedItem = z.infer<typeof questionBankItemSeedSchema>

export function validateQuestionBankSeed(items: unknown[]) {
  const errors: string[] = []
  const parsed: QuestionBankSeedItem[] = []
  const seedKeys = new Map<string, number>()

  items.forEach((item, index) => {
    const result = questionBankItemSeedSchema.safeParse(item)
    const label =
      item &&
      typeof item === "object" &&
      "seedKey" in item &&
      typeof item.seedKey === "string"
        ? item.seedKey
        : `index ${index}`

    if (!result.success) {
      for (const issue of result.error.issues) {
        const path = issue.path.length > 0 ? issue.path.join(".") : "item"
        errors.push(`${label}: ${path} — ${issue.message}`)
      }
      return
    }

    const previous = seedKeys.get(result.data.seedKey)
    if (previous != null) {
      errors.push(
        `${label}: duplicate seedKey (also at index ${previous})`
      )
    } else {
      seedKeys.set(result.data.seedKey, index)
    }

    parsed.push(result.data)
  })

  if (errors.length > 0) {
    throw new Error(
      `Seed validation failed with ${errors.length} issue(s):\n- ${errors.join("\n- ")}`
    )
  }

  return parsed
}
