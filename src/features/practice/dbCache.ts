import { getGlobalTag, getIdTag, getUserTag } from "@/lib/dataCache"
import { revalidateTag } from "next/cache"

export function getPracticeSessionGlobalTag() {
  return getGlobalTag("practiceSessions")
}

export function getPracticeSessionUserTag(userId: string) {
  return getUserTag("practiceSessions", userId)
}

export function getPracticeSessionIdTag(id: string) {
  return getIdTag("practiceSessions", id)
}

export function getSessionAttemptIdTag(id: string) {
  return getIdTag("sessionAttempts", id)
}

export function getQuestionBankItemGlobalTag() {
  return getGlobalTag("questionBankItems")
}

export function getQuestionBankItemIdTag(id: string) {
  return getIdTag("questionBankItems", id)
}

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag)
  } catch {
    // Safely no-op outside Next.js request context (e.g., test scripts)
  }
}

import { revalidateAnalyticsCache } from "@/features/analytics/dbCache"

export function revalidatePracticeSessionCache({
  id,
  userId,
}: {
  id: string
  userId: string
}) {
  safeRevalidateTag(getPracticeSessionGlobalTag())
  safeRevalidateTag(getPracticeSessionUserTag(userId))
  safeRevalidateTag(getPracticeSessionIdTag(id))
  revalidateAnalyticsCache(userId)
}

export function revalidateSessionAttemptCache({
  id,
  sessionId,
  userId,
}: {
  id: string
  sessionId: string
  userId: string
}) {
  safeRevalidateTag(getSessionAttemptIdTag(id))
  revalidatePracticeSessionCache({ id: sessionId, userId })
}
