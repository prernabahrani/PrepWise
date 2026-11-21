import { QuestionDifficulty } from "@/drizzle/schema"

export function formatQuestionDifficulty(difficulty: QuestionDifficulty) {
  switch (difficulty) {
    case "easy":
      return "Easy"
    case "medium":
      return "Medium"
    case "hard":
      return "Hard"
    default:
      throw new Error(
        `Unknown question difficulty: ${difficulty satisfies never}`
      )
  }
}

export function stripScoreLine(markdown: string): string {
  return markdown
    .replace(/\n?---\s*\n?SCORE:\s*[0-9]+(?:\.[0-9]+)?\s*\/\s*10\s*$/i, "")
    .replace(/\n?SCORE:\s*[0-9]+(?:\.[0-9]+)?\s*\/\s*10\s*$/i, "")
    .trim()
}

export function extractScore(markdown: string): number | null {
  const match = markdown.match(/SCORE:\s*([0-9]+(?:\.[0-9]+)?)\s*\/\s*10/i)
  if (!match) return null
  const parsed = parseFloat(match[1])
  return isNaN(parsed) ? null : Math.min(10, Math.max(0, parsed))
}
