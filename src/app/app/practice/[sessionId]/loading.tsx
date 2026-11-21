import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/Skeleton"

export default function PracticeRunnerLoading() {
  return (
    <div className="container max-w-3xl my-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-28" />
        </div>
        <Skeleton className="h-9 w-24 rounded-lg" />
      </div>

      <Skeleton className="h-1.5 w-full rounded-full" />

      <Card>
        <CardHeader className="space-y-3">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-3/4" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-40 w-full rounded-md" />
          <div className="flex justify-between items-center pt-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-36 rounded-md" />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
