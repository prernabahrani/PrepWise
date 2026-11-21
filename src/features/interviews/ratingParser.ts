/**
 * Pure, defensive parser to extract numeric interview ratings from generated feedback markdown.
 * 
 * Prompt format expectation from src/services/ai/interviews.ts:
 * "Include a number rating (out of 10) in the heading for each category
 * (e.g., 'Communication Clarity: 8/10') as well as an overall rating at the very start of the response."
 * 
 * Clamps 0-10, returns null on any doubt, NEVER throws.
 */
export function parseInterviewRating(
  markdown: string | null | undefined
): number | null {
  if (!markdown || typeof markdown !== "string") {
    return null
  }

  try {
    const text = markdown.trim()
    if (text.length === 0) return null

    // 1. Check for overall rating near the start (first 1000 characters)
    // Strip markdown formatting symbols (*, _, #) for clean regex matching
    const headerSlice = text.slice(0, 1000)
    const cleanHeader = headerSlice.replace(/[*_#]/g, " ")

    const overallPatterns = [
      /\boverall[a-z\s]{0,35}[:\-–]\s*(\d+(?:\.\d+)?)\s*(?:\/|\s+out\s+of\s+)\s*10\b/i,
      /\boverall\s+(?:rating|score)\s*[:\-–]?\s*(\d+(?:\.\d+)?)\b/i,
      /\b(?:rating|score)\s*[:\-–]\s*(\d+(?:\.\d+)?)\s*(?:\/|\s+out\s+of\s+)\s*10\b/i,
      /^\s*overall[a-z\s]{0,35}[:\-–]?\s*(\d+(?:\.\d+)?)\s*\/\s*10\b/im,
    ]

    for (const pattern of overallPatterns) {
      const match = cleanHeader.match(pattern)
      if (match && match[1]) {
        const val = parseFloat(match[1])
        if (!isNaN(val) && val >= 0 && val <= 10) {
          return Number(val.toFixed(1))
        }
      }
    }

    // 2. Fallback: Parse category heading ratings e.g. "## 1. Communication Clarity: 8/10"
    const categoryMatches = Array.from(
      text.matchAll(
        /(?:communication|confidence|response\s+quality|pacing|engagement|role\s+fit|strengths)[\w\s&]*[:\-–]\s*(\d+(?:\.\d+)?)\s*\/\s*10\b/gi
      )
    )

    if (categoryMatches.length >= 3) {
      const categoryRatings: number[] = []
      for (const m of categoryMatches) {
        const parsed = parseFloat(m[1])
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 10) {
          categoryRatings.push(parsed)
        }
      }

      if (categoryRatings.length >= 3) {
        const mean =
          categoryRatings.reduce((sum, n) => sum + n, 0) /
          categoryRatings.length
        return Number(mean.toFixed(1))
      }
    }

    return null
  } catch {
    return null
  }
}
