import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { BrainCircuitIcon, PlayIcon, RefreshCcwIcon } from "lucide-react"

export function BrandNewUserEmptyState() {
  return (
    <Card className="border-dashed border-primary/30 bg-primary/5 py-10 px-4 text-center">
      <CardContent className="max-w-md mx-auto space-y-4">
        <div className="size-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto text-primary">
          <BrainCircuitIcon className="size-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold tracking-tight">
            Welcome to your Analytics Dashboard!
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Your personal interview readiness metrics, score progression charts, domain breakdowns, and keyword weakness detection will appear here as soon as you complete your first practice session.
          </p>
        </div>

        <Button asChild size="lg" className="cursor-pointer font-semibold mt-2">
          <Link href="/app/practice/new">
            <PlayIcon className="size-4 mr-2" />
            Start your first practice session
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

export function FilterEmptyBanner({
  hasDomainFilter,
}: {
  hasDomainFilter: boolean
}) {
  return (
    <div className="p-4 rounded-lg border border-dashed bg-muted/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
      <div className="flex items-center gap-2">
        <RefreshCcwIcon className="size-4 text-primary shrink-0" />
        <span>No session records match your selected timeframe or domain filter.</span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-7 text-xs cursor-pointer"
        >
          <Link href="/app/dashboard?range=all">
            Try All time
          </Link>
        </Button>

        {hasDomainFilter && (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-7 text-xs cursor-pointer"
          >
            <Link href="/app/dashboard">
              Clear domain filter
            </Link>
          </Button>
        )}
      </div>
    </div>
  )
}
