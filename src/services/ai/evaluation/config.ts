export const WEIGHTS = {
  keyword: 0.3,
  semantic: 0.3,
  llm: 0.4,
} as const

// Assert weights sum to 1.0 at module load
const weightSum = WEIGHTS.keyword + WEIGHTS.semantic + WEIGHTS.llm
if (Math.abs(weightSum - 1.0) > 1e-6) {
  throw new Error(`Evaluation WEIGHTS must sum to 1.0, got ${weightSum}`)
}

export const SEMANTIC_FLOOR = 0.5
export const SEMANTIC_CEILING = 0.85

// Currently supported Gemini embedding model confirmed via Google Generative Language API
export const EMBEDDING_MODEL_ID = "gemini-embedding-001"
export const EMBEDDING_DIMENSIONS = 768

export const MAX_ANSWER_CHARS = 4000
export const MIN_ANSWER_CHARS = 10
export const LLM_TEMPERATURE = 0
export const SUBMIT_GRACE_SECONDS = 3
