import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/Skeleton"

export default function PracticeReportLoading() {
  return (
    <div className="container max-w-4xl my-6 space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-80" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map(i => (
          <Card key={i} className="p-4 space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-3 w-36" />
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="space-y-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-16 w-full rounded-md" />
          <Skeleton className="h-16 w-full rounded-md" />
        </CardContent>
      </Card>

      <div className="space-y-4">
        {[1, 2].map(i => (
          <Card key={i} className="space-y-4 p-6">
            <div className="flex justify-between">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-5 w-16" />
            </div>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-24 w-full rounded-md" />
          </Card>
        ))}
      </div>
    </div>
  )
}
