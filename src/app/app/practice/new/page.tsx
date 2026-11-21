import { BackLink } from "@/components/BackLink"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PracticeSetupForm } from "@/features/practice/components/PracticeSetupForm"
import { countAvailableQuestions } from "@/features/practice/db"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"

import { QuestionBankDomain, questionBankDomains } from "@/drizzle/schema/questionBankEnums"
import { QuestionDifficulty, questionDifficulties } from "@/drizzle/schema/questionDifficulty"

export default async function NewPracticeSessionPage({
  searchParams,
}: {
  searchParams: Promise<{ domains?: string; difficulty?: string }>
}) {
  const { userId, redirectToSignIn } = await getCurrentUser()
  if (userId == null) return redirectToSignIn()

  const params = await searchParams

  const rawDomains = params.domains
    ?.split(",")
    .map(d => d.trim().toLowerCase())
    .filter((d): d is QuestionBankDomain =>
      (questionBankDomains as readonly string[]).includes(d)
    )

  const defaultDomains: QuestionBankDomain[] | "mixed" =
    rawDomains && rawDomains.length > 0
      ? rawDomains.length === questionBankDomains.length
        ? "mixed"
        : rawDomains
      : "mixed"

  const defaultDifficulty: QuestionDifficulty | "mixed" =
    params.difficulty &&
    (questionDifficulties as readonly string[]).includes(
      params.difficulty.toLowerCase()
    )
      ? (params.difficulty.toLowerCase() as QuestionDifficulty)
      : "mixed"

  const initialCount = await countAvailableQuestions({
    domains: defaultDomains,
    difficulty: defaultDifficulty,
  })

  return (
    <div className="container max-w-3xl my-6 space-y-6">
      <BackLink href="/app/practice">Practice Sessions</BackLink>

      <Card>
        <CardHeader>
          <CardTitle className="text-2xl md:text-3xl">
            Configure Practice Session
          </CardTitle>
          <CardDescription>
            Test your knowledge against curated technical interview questions.
            Answers are timed and scored using deterministic keyword checks, semantic embeddings, and LLM rubric evaluation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PracticeSetupForm
            initialAvailableCount={initialCount}
            defaultDomains={defaultDomains}
            defaultDifficulty={defaultDifficulty}
          />
        </CardContent>
      </Card>
    </div>
  )
}
