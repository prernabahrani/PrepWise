import { QuestionBankDomain } from "@/drizzle/schema/questionBankEnums"
import { QuestionDifficulty } from "@/drizzle/schema/questionDifficulty"

export const ACCURACY_THRESHOLD = 6
export const MIN_ATTEMPTS_FOR_WEAK_AREA = 3
export const READINESS_RECENT_SESSIONS = 5
export const READINESS_WEIGHT_SCORE = 0.7
export const READINESS_WEIGHT_COVERAGE = 0.3
export const READINESS_COVERAGE_MIN_ATTEMPTS = 3
export const TOP_MISSED_KEYWORDS = 10
export const RECENT_SESSIONS_LIMIT = 8
export const BENCHMARK_MIN_USERS = 5

export const DATE_RANGES = ["7d", "30d", "all"] as const
export type DateRange = (typeof DATE_RANGES)[number]

export const DOMAIN_LABELS: Record<QuestionBankDomain, string> = {
  dsa: "Data Structures",
  algorithms: "Algorithms",
  os: "Operating Systems",
  dbms: "DBMS & SQL",
  networks: "Computer Networks",
  oop: "OOP & Design",
  hr: "Behavioral & HR",
}

export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
}

// Assert weights sum to 1 at module load
const readinessWeightSum = READINESS_WEIGHT_SCORE + READINESS_WEIGHT_COVERAGE
if (Math.abs(readinessWeightSum - 1.0) > 1e-6) {
  throw new Error(
    `Readiness weights must sum to 1.0, got ${readinessWeightSum}`
  )
}

export const READINESS_TOOLTIP_DESCRIPTION =
  "Readiness score (0-100) evaluates interview preparedness: 70% based on average score over your last 5 completed sessions, and 30% based on domain breadth coverage across all 7 core domains with at least 3 questions answered each."

