import { count, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { env } from "@/data/env/server"
import { QuestionBankItemTable } from "@/drizzle/schema"
import { algorithmsItems } from "./data/algorithms"
import { dbmsItems } from "./data/dbms"
import { dsaItems } from "./data/dsa"
import { hrItems } from "./data/hr"
import { networksItems } from "./data/networks"
import { oopItems } from "./data/oop"
import { osItems } from "./data/os"
import { validateQuestionBankSeed } from "./schema"

const items = validateQuestionBankSeed([
  ...dsaItems,
  ...algorithmsItems,
  ...osItems,
  ...dbmsItems,
  ...networksItems,
  ...oopItems,
  ...hrItems,
])

const db = drizzle(env.DATABASE_URL)

async function seed() {
  const [{ value: beforeCount }] = await db
    .select({ value: count() })
    .from(QuestionBankItemTable)

  for (const item of items) {
    await db
      .insert(QuestionBankItemTable)
      .values({
        seedKey: item.seedKey,
        domain: item.domain,
        type: item.type,
        difficulty: item.difficulty,
        subtopic: item.subtopic,
        text: item.text,
        modelAnswer: item.modelAnswer,
        keywords: item.keywords,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: QuestionBankItemTable.seedKey,
        set: {
          text: item.text,
          modelAnswer: item.modelAnswer,
          keywords: item.keywords,
          subtopic: item.subtopic,
          difficulty: item.difficulty,
          updatedAt: new Date(),
        },
      })
  }

  const [{ value: afterCount }] = await db
    .select({ value: count() })
    .from(QuestionBankItemTable)

  const inserted = afterCount - beforeCount
  const updated = items.length - inserted

  const grouped = await db
    .select({
      domain: QuestionBankItemTable.domain,
      difficulty: QuestionBankItemTable.difficulty,
      n: count(),
    })
    .from(QuestionBankItemTable)
    .where(eq(QuestionBankItemTable.isActive, true))
    .groupBy(QuestionBankItemTable.domain, QuestionBankItemTable.difficulty)
    .orderBy(QuestionBankItemTable.domain, QuestionBankItemTable.difficulty)

  console.log(`seeded ${items.length} validated items`)
  console.log(`inserted ${inserted}, updated ${updated}, total rows ${afterCount}`)
  for (const row of grouped) {
    console.log(`${row.domain}\t${row.difficulty}\t${row.n}`)
  }
}

seed().catch(error => {
  console.error(error)
  process.exit(1)
})
