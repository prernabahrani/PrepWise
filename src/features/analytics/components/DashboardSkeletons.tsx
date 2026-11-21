import { Skeleton } from "@/components/Skeleton"
import { Card, CardContent, CardHeader } from "@/components/ui/card"

export function KpisSkeleton() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
      {[1, 2, 3, 4, 5, 6].map(i => (
        <Card key={i} className="p-4 space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-3 w-20" />
        </Card>
      ))}
    </div>
  )
}

export function ScoreTrendSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <CardHeader className="p-0 space-y-1">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3 w-64" />
      </CardHeader>
      <CardContent className="p-0">
        <Skeleton className="h-[260px] w-full rounded-md" />
      </CardContent>
    </Card>
  )
}

export function DomainPerformanceSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <CardHeader className="p-0 space-y-1">
        <Skeleton className="h-5 w-52" />
        <Skeleton className="h-3 w-72" />
      </CardHeader>
      <CardContent className="p-0 space-y-6">
        <Skeleton className="h-[220px] w-full rounded-md" />
        <Skeleton className="h-[200px] w-full rounded-md" />
      </CardContent>
    </Card>
  )
}

export function DifficultySkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <CardHeader className="p-0 space-y-1">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3 w-56" />
      </CardHeader>
      <CardContent className="p-0">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[1, 2, 3].map(i => (
            <Skeleton key={i} className="h-28 w-full rounded-lg" />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function WeakAreasSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <CardHeader className="p-0 space-y-1">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-64" />
      </CardHeader>
      <CardContent className="p-0 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-10 w-full rounded-md" />
      </CardContent>
    </Card>
  )
}

export function BenchmarksSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <CardHeader className="p-0 space-y-1">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-64" />
      </CardHeader>
      <CardContent className="p-0 space-y-4">
        <Skeleton className="h-[220px] w-full rounded-md" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} className="h-10 w-full rounded-md" />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function InterviewRatingsSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <CardHeader className="p-0 space-y-1">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-60" />
      </CardHeader>
      <CardContent className="p-0">
        <Skeleton className="h-[180px] w-full rounded-md" />
      </CardContent>
    </Card>
  )
}

export function RecentSessionsSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <CardHeader className="p-0 space-y-1">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-60" />
      </CardHeader>
      <CardContent className="p-0 space-y-3">
        {[1, 2, 3, 4].map(i => (
          <Skeleton key={i} className="h-14 w-full rounded-md" />
        ))}
      </CardContent>
    </Card>
  )
}

export function DashboardFullSkeleton() {
  return (
    <div className="container max-w-7xl my-6 space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
      </div>
      <Skeleton className="h-12 w-full rounded-lg" />
      <KpisSkeleton />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ScoreTrendSkeleton />
        <DomainPerformanceSkeleton />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DifficultySkeleton />
        <WeakAreasSkeleton />
      </div>
      <RecentSessionsSkeleton />
    </div>
  )
}
