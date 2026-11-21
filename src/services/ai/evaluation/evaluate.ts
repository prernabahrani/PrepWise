import { MIN_ANSWER_CHARS, WEIGHTS } from "./config"
import { calculateKeywordScore } from "./keywordScore"
import { calculateSemanticScore } from "./semanticScore"
import { calculateLlmScore } from "./llmScore"

export interface EvaluateAnswerParams {
  question: string
  modelAnswer: string
  keywords: string[]
  answerText: string | null | undefined
  timedOut?: boolean
  apiKey?: string
}

export interface EvaluateAnswerResult {
  keyword: number
  semantic: number | null
  llm: number | null
  finalScore: number
  matched: string[]
  missed: string[]
  strengths: string[]
  gaps: string[]
  improvements: string[]
  feedback: string
  status: "evaluated" | "partial"
  failures: string[]
}

/**
 * Evaluates a candidate's answer across keyword coverage, semantic similarity,
 * and LLM rubric grading. Robust against timeouts, empty answers, and AI provider failures.
 */
export async function evaluateAnswer({
  question,
  modelAnswer,
  keywords,
  answerText,
  timedOut = false,
  apiKey,
}: EvaluateAnswerParams): Promise<EvaluateAnswerResult> {
  const trimmed = answerText ? answerText.trim() : ""

  // Case 1: Timed out before submission
  if (timedOut) {
    return {
      keyword: 0,
      semantic: 0,
      llm: 0,
      finalScore: 0,
      matched: [],
      missed: [...keywords],
      strengths: [],
      gaps: ["No answer submitted before the time limit expired."],
      improvements: ["Practice answering within the target time duration."],
      feedback: "This attempt timed out before an answer was submitted. Score is 0.0/10.",
      status: "evaluated",
      failures: [],
    }
  }

  // Case 2: Empty or near-empty answer
  if (trimmed.length < MIN_ANSWER_CHARS) {
    return {
      keyword: 0,
      semantic: 0,
      llm: 0,
      finalScore: 0,
      matched: [],
      missed: [...keywords],
      strengths: [],
      gaps: ["The submitted answer was blank or too short to evaluate."],
      improvements: ["Provide a complete explanation detailing core concepts and tradeoffs."],
      feedback: "No substantive answer was provided. Score is 0.0/10.",
      status: "evaluated",
      failures: [],
    }
  }

  // Calculate deterministic keyword score
  const keywordRes = calculateKeywordScore(trimmed, keywords)

  // Execute AI services concurrently with failure isolation
  const [semanticSettled, llmSettled] = await Promise.allSettled([
    calculateSemanticScore(trimmed, modelAnswer, apiKey),
    calculateLlmScore({ question, modelAnswer, answerText: trimmed, apiKey }),
  ])

  const failures: string[] = []
  let semanticScore: number | null = null
  let llmScore: number | null = null
  let strengths: string[] = []
  let gaps: string[] = []
  let improvements: string[] = []
  let feedbackText = ""

  if (semanticSettled.status === "fulfilled") {
    semanticScore = semanticSettled.value.score
  } else {
    failures.push(`Semantic evaluation failed: ${semanticSettled.reason?.message || "Unknown error"}`)
  }

  if (llmSettled.status === "fulfilled") {
    llmScore = llmSettled.value.score
    strengths = llmSettled.value.strengths
    gaps = llmSettled.value.gaps
    improvements = llmSettled.value.improvements
    feedbackText = llmSettled.value.feedback
  } else {
    failures.push(`LLM evaluation failed: ${llmSettled.reason?.message || "Unknown error"}`)
    feedbackText = `Automated rubric grading was unavailable. Keywords captured: ${keywordRes.matched.length} of ${keywords.length}.`
  }

  // Renormalize weights across available scores
  let totalWeight = 0
  let weightedSum = 0

  // Keyword always contributes
  totalWeight += WEIGHTS.keyword
  weightedSum += WEIGHTS.keyword * keywordRes.score

  if (semanticScore != null) {
    totalWeight += WEIGHTS.semantic
    weightedSum += WEIGHTS.semantic * semanticScore
  }

  if (llmScore != null) {
    totalWeight += WEIGHTS.llm
    weightedSum += WEIGHTS.llm * llmScore
  }

  const finalScoreRaw = totalWeight > 0 ? weightedSum / totalWeight : keywordRes.score
  const finalScore = Math.min(10, Math.max(0, Number(finalScoreRaw.toFixed(1))))
  const status: "evaluated" | "partial" = failures.length === 0 ? "evaluated" : "partial"

  return {
    keyword: keywordRes.score,
    semantic: semanticScore,
    llm: llmScore,
    finalScore,
    matched: keywordRes.matched,
    missed: keywordRes.missed,
    strengths,
    gaps,
    improvements,
    feedback: feedbackText,
    status,
    failures,
  }
}
