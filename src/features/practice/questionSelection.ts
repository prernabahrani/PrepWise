import crypto from "node:crypto"

/**
 * Shuffles an array in place using the Fisher-Yates algorithm.
 * Uses crypto.randomInt for cryptographically secure, uniform pseudo-random number generation.
 */
export function fisherYatesShuffle<T>(array: T[]): T[] {
  const result = [...array]
  for (let i = result.length - 1; i > 0; i--) {
    // Generate an integer j such that 0 <= j <= i
    const j = crypto.randomInt(0, i + 1)
    const temp = result[i]
    result[i] = result[j]
    result[j] = temp
  }
  return result
}

export type SelectionResult<T> =
  | { success: true; questions: T[] }
  | { success: false; error: string; available: number; requested: number }

/**
 * Selects exactly N distinct items from the pool matching the filters.
 * Rejects with an explicit error result if the available pool has fewer than N questions;
 * never silently shrinks the requested question count.
 */
export function selectQuestionsForSession<T>(
  pool: T[],
  count: number
): SelectionResult<T> {
  if (pool.length < count) {
    return {
      success: false,
      error: `Not enough questions in bank matching filters. Required ${count}, but only found ${pool.length}.`,
      available: pool.length,
      requested: count,
    }
  }

  const shuffled = fisherYatesShuffle(pool)
  return {
    success: true,
    questions: shuffled.slice(0, count),
  }
}
