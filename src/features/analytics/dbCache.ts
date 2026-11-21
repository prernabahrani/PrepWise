import { getGlobalTag, getUserTag } from "@/lib/dataCache"
import { revalidateTag } from "next/cache"

export function getAnalyticsGlobalTag() {
  return getGlobalTag("analytics")
}

export function getAnalyticsUserTag(userId: string) {
  return getUserTag("analytics", userId)
}

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag)
  } catch {
    // Safely no-op outside Next.js request context (e.g., test scripts)
  }
}

export function revalidateAnalyticsCache(userId: string) {
  safeRevalidateTag(getAnalyticsGlobalTag())
  safeRevalidateTag(getAnalyticsUserTag(userId))
}
