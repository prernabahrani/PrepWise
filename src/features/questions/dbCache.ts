import { db } from "@/drizzle/db"
import { JobInfoTable } from "@/drizzle/schema"
import { revalidateAnalyticsCache } from "@/features/analytics/dbCache"
import { getGlobalTag, getIdTag, getJobInfoTag } from "@/lib/dataCache"
import { eq } from "drizzle-orm"
import { revalidateTag } from "next/cache"

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag)
  } catch {
    // Safely no-op outside Next.js request context
  }
}

export function getQuestionGlobalTag() {
  return getGlobalTag("questions")
}

export function getQuestionJobInfoTag(jobInfoId: string) {
  return getJobInfoTag("questions", jobInfoId)
}

export function getQuestionIdTag(id: string) {
  return getIdTag("questions", id)
}

export async function revalidateQuestionCache({
  id,
  jobInfoId,
  userId,
}: {
  id: string
  jobInfoId: string
  userId?: string
}) {
  safeRevalidateTag(getQuestionGlobalTag())
  safeRevalidateTag(getQuestionJobInfoTag(jobInfoId))
  safeRevalidateTag(getQuestionIdTag(id))

  if (userId) {
    revalidateAnalyticsCache(userId)
  } else {
    try {
      const jobInfo = await db.query.JobInfoTable.findFirst({
        where: eq(JobInfoTable.id, jobInfoId),
        columns: { userId: true },
      })
      if (jobInfo) revalidateAnalyticsCache(jobInfo.userId)
    } catch {
      // Safely ignore lookup failure in standalone contexts
    }
  }
}
