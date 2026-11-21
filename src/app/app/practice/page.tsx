import { Suspense } from "react"
import Link from "next/link"
import { getCurrentUser } from "@/services/clerk/lib/getCurrentUser"
import { Button } from "@/components/ui/button"
import { SessionHistory } from "@/features/practice/components/SessionHistory"
import { Card, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/Skeleton"
import { PlusIcon } from "lucide-react"

export default async function PracticeHubPage() {
  const { userId, redirectToSignIn } = await getCurrentUser()
  if (userId == null) return redirectToSignIn()

  return (
    <div className="container max-w-5xl my-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            Practice Sessions
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Timed, scored question bank sessions across core CS and technical domains.
          </p>
        </div>

        <Button asChild size="lg" className="cursor-pointer shrink-0">
          <Link href="/app/practice/new">
            <PlusIcon className="mr-2 size-5" />
            Start Practice Session
          </Link>
        </Button>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">
          Session History
        </h2>

        <Suspense fallback={<SessionHistorySkeleton />}>
          <SessionHistory userId={userId} />
        </Suspense>
      </div>
    </div>
  )
}

function SessionHistorySkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[1, 2, 3, 4].map(i => (
        <Card key={i} className="p-4 space-y-3">
          <CardHeader className="p-0 space-y-2">
            <div className="flex justify-between items-center">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-5 w-16" />
            </div>
            <Skeleton className="h-3 w-48" />
          </CardHeader>
          <div className="space-y-2 py-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <Skeleton className="h-8 w-full rounded-md" />
        </Card>
      ))}
    </div>
  )
}
