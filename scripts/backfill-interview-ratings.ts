import { db } from "../src/drizzle/db"
import { InterviewTable } from "../src/drizzle/schema"
import { parseInterviewRating } from "../src/features/interviews/ratingParser"
import { revalidateInterviewCache } from "../src/features/interviews/dbCache"
import { and, eq, isNotNull, isNull } from "drizzle-orm"

async function main() {
  const args = process.argv.slice(2)
  const isApply = args.includes("--apply")

  console.log(`Starting interview rating backfill [mode: ${isApply ? "APPLY" : "DRY RUN"}]...`)

  const rows = await db
    .select({
      id: InterviewTable.id,
      feedback: InterviewTable.feedback,
      rating: InterviewTable.rating,
      jobInfoId: InterviewTable.jobInfoId,
    })
    .from(InterviewTable)
    .where(and(isNotNull(InterviewTable.feedback), isNull(InterviewTable.rating)))

  console.log(`Found ${rows.length} interviews with feedback but null rating.`)

  let parsedCount = 0
  let unparsedCount = 0

  for (const row of rows) {
    const rating = parseInterviewRating(row.feedback)
    if (rating != null) {
      parsedCount++
      console.log(`Interview ${row.id}: parsed rating = ${rating}/10`)
      if (isApply) {
        const [updated] = await db
          .update(InterviewTable)
          .set({ rating })
          .where(eq(InterviewTable.id, row.id))
          .returning()
        if (updated) {
          revalidateInterviewCache(updated)
        }
      }
    } else {
      unparsedCount++
      console.log(`Interview ${row.id}: could not extract rating from feedback text.`)
    }
  }

  console.log("\nSummary:")
  console.log(`Total checked: ${rows.length}`)
  console.log(`Successfully parsed: ${parsedCount}`)
  console.log(`Unparsed / null: ${unparsedCount}`)

  if (!isApply) {
    console.log("\nDry run complete. No database changes were applied.")
    console.log("To apply these changes, run with: npm run ... -- --apply (after explicit user confirmation).")
  } else {
    console.log("\nAll parsed ratings applied successfully!")
  }

  process.exit(0)
}

main().catch(err => {
  console.error("Backfill failed:", err)
  process.exit(1)
})
