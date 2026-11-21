import { parseInterviewRating } from "../src/features/interviews/ratingParser"
import assert from "node:assert"

const testCases = [
  {
    input: "## Overall Rating: 8.5/10\n\nYou did a great job on system design...",
    expected: 8.5,
  },
  {
    input: "**Overall Rating:** 7/10\n1. Communication Clarity: 7/10",
    expected: 7.0,
  },
  {
    input: "# Overall Performance Assessment: 9 out of 10\n\nSolid answers.",
    expected: 9.0,
  },
  {
    input: "Overall Score: 6.5 / 10\nGood detail on database indexes.",
    expected: 6.5,
  },
  {
    input: "Overall Rating: 10/10 - Flawless interview responses.",
    expected: 10.0,
  },
  {
    input:
      "Here is your feedback:\n\n1. Communication Clarity: 8/10\n2. Confidence: 6/10\n3. Response Quality: 7/10\n4. Pacing: 7/10",
    expected: 7.0, // average of 8, 6, 7, 7 = 28/4 = 7.0
  },
  {
    input: "Random notes without any scores or structure.",
    expected: null,
  },
  {
    input: "",
    expected: null,
  },
  {
    input: null,
    expected: null,
  },
]

console.log("Running self-check tests for parseInterviewRating...")
for (let i = 0; i < testCases.length; i++) {
  const { input, expected } = testCases[i]
  const actual = parseInterviewRating(input)
  assert.strictEqual(
    actual,
    expected,
    `Test case ${i + 1} failed. Expected ${expected}, got ${actual}`
  )
}
console.log("✓ All 9 parseInterviewRating test cases passed successfully!")
