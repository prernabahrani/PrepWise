import { cosineSimilarity, embedMany } from "ai"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import {
  EMBEDDING_MODEL_ID,
  SEMANTIC_CEILING,
  SEMANTIC_FLOOR,
} from "./config"

/**
 * Piecewise-linear mapping of raw cosine similarity onto a 0-10 score.
 *
 * Why a simple 0-to-1 linear scaling is fundamentally flawed for embeddings:
 * In dense transformer embedding spaces (especially for technical text), vectors
 * occupy an anisotropic cone rather than the entire unit hypersphere.
 * Even completely irrelevant or contradictory technical paragraphs routinely yield
 * a cosine similarity between 0.35 and 0.50 due to shared technical stop-words, syntax,
 * and domain vocabulary. Conversely, two human-authored correct explanations that use
 * different phrasing rarely exceed a cosine similarity of 0.85 to 0.90.
 * A naive 0-1 scale would therefore compress all meaningful evaluation variance into
 * a narrow middle band (e.g., 4 to 8.5) and award generous passing credit to nonsense.
 * By anchoring SEMANTIC_FLOOR at ~0.50 and SEMANTIC_CEILING at ~0.85, we establish
 * zero credit below the domain noise threshold and full credit for strong semantic equivalence.
 */
export function mapCosineToScore(rawCosine: number): number {
  if (rawCosine <= SEMANTIC_FLOOR) {
    return 0
  }
  if (rawCosine >= SEMANTIC_CEILING) {
    return 10
  }
  const ratio = (rawCosine - SEMANTIC_FLOOR) / (SEMANTIC_CEILING - SEMANTIC_FLOOR)
  const score = Number((ratio * 10).toFixed(1))
  return Math.min(10, Math.max(0, score))
}

export interface SemanticScoreResult {
  score: number // 0-10, clamped to 1 decimal place
  rawCosine: number // Unmapped cosine similarity
}

/**
 * Generates embeddings for the candidate answer and model answer in a single batch,
 * then computes cosine similarity and maps it to a calibrated 0-10 score.
 */
export async function calculateSemanticScore(
  answerText: string,
  modelAnswer: string,
  apiKey?: string
): Promise<SemanticScoreResult> {
  const key = apiKey || process.env.GEMINI_API_KEY
  if (!key) {
    throw new Error("Missing GEMINI_API_KEY for embedding model")
  }

  const google = createGoogleGenerativeAI({ apiKey: key })
  const embeddingModel = google.textEmbeddingModel(EMBEDDING_MODEL_ID, {
    taskType: "SEMANTIC_SIMILARITY",
  })

  const { embeddings } = await embedMany({
    model: embeddingModel,
    values: [answerText, modelAnswer],
  })

  if (!embeddings || embeddings.length < 2) {
    throw new Error("Embedding call failed to return 2 vectors")
  }

  const rawCosine = cosineSimilarity(embeddings[0], embeddings[1])
  const score = mapCosineToScore(rawCosine)

  return {
    score,
    rawCosine: Number(rawCosine.toFixed(4)),
  }
}
