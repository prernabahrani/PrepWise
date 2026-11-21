/**
 * Lightweight, deterministic English suffix-stripping stemmer.
 * Avoids external NLP dependencies while handling common plurals, tenses, and derivational suffixes.
 */
export function stemWord(word: string): string {
  const w = word.toLowerCase().trim()
  if (w.length <= 3) return w

  // Suffix rules in order of specificity
  const suffixes: [RegExp, string][] = [
    [/ational$/, "ate"],
    [/tional$/, "tion"],
    [/ization$/, "ize"],
    [/isation$/, "ise"],
    [/iveness$/, "ive"],
    [/fulness$/, "ful"],
    [/ousness$/, "ous"],
    [/ments?$/, ""],
    [/ables?$/, ""],
    [/ibles?$/, ""],
    [/ingly$/, ""],
    [/ings?$/, ""],
    [/edly$/, ""],
    [/ated$/, "ate"],
    [/ized$/, "ize"],
    [/ised$/, "ise"],
    [/ied$/, "y"],
    [/ies$/, "y"],
    [/ves$/, "f"],
    [/es$/, ""],
    [/ed$/, ""],
    [/ly$/, ""],
    [/ive$/, ""],
    [/ize$/, ""],
    [/ise$/, ""],
    [/al$/, ""],
    [/s$/, ""],
  ]

  for (const [pattern, replacement] of suffixes) {
    if (pattern.test(w)) {
      const stemmed = w.replace(pattern, replacement)
      if (stemmed.length >= 3) {
        return stemmed
      }
    }
  }

  return w
}

/**
 * Normalizes text: lowercase, replaces hyphens and underscores with spaces,
 * strips other punctuation, and collapses consecutive whitespace.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[-_]/g, " ")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Splits text into a sequence of stemmed tokens.
 */
export function tokenizeAndStem(text: string): string[] {
  const normalized = normalizeText(text)
  if (!normalized) return []
  return normalized.split(" ").filter(Boolean).map(stemWord)
}

/**
 * Checks whether an ordered phrase of stem tokens appears in an array of text stem tokens.
 */
function containsStemPhrase(textStems: string[], phraseStems: string[]): boolean {
  if (phraseStems.length === 0) return true
  if (phraseStems.length > textStems.length) return false

  for (let i = 0; i <= textStems.length - phraseStems.length; i++) {
    let match = true
    for (let j = 0; j < phraseStems.length; j++) {
      if (textStems[i + j] !== phraseStems[j]) {
        match = false
        break
      }
    }
    if (match) return true
  }

  return false
}

export interface KeywordScoreResult {
  score: number // 0-10, coverage * 10, clamped to 1 decimal place
  matched: string[] // Original keyword strings
  missed: string[] // Original keyword strings
}

/**
 * Deterministically evaluates keyword presence in the candidate answer.
 * Single-word keywords match by stem; multi-word keywords match as ordered stem phrases.
 */
export function calculateKeywordScore(
  answerText: string,
  keywords: string[]
): KeywordScoreResult {
  if (!keywords || keywords.length === 0) {
    return { score: 10, matched: [], missed: [] }
  }

  const textStems = tokenizeAndStem(answerText)
  const matched: string[] = []
  const missed: string[] = []

  for (const originalKeyword of keywords) {
    const keywordStems = tokenizeAndStem(originalKeyword)
    if (keywordStems.length === 0) {
      continue
    }

    const isPresent = containsStemPhrase(textStems, keywordStems)
    if (isPresent) {
      matched.push(originalKeyword)
    } else {
      missed.push(originalKeyword)
    }
  }

  const coverage = keywords.length > 0 ? matched.length / keywords.length : 0
  const score = Number((coverage * 10).toFixed(1))

  return {
    score: Math.min(10, Math.max(0, score)),
    matched,
    missed,
  }
}
