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

export function getInterviewGlobalTag() {
  return getGlobalTag("interviews")
}

export function getInterviewJobInfoTag(jobInfoId: string) {
  return getJobInfoTag("interviews", jobInfoId)
}

export function getInterviewIdTag(id: string) {
  return getIdTag("interviews", id)
}

export async function revalidateInterviewCache({
  id,
  jobInfoId,
  userId,
}: {
  id: string
  jobInfoId: string
  userId?: string
}) {
  safeRevalidateTag(getInterviewGlobalTag())
  safeRevalidateTag(getInterviewJobInfoTag(jobInfoId))
  safeRevalidateTag(getInterviewIdTag(id))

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
