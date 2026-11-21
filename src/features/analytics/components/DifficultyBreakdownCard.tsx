import { DifficultyStat } from "../queries"
import { DIFFICULTY_LABELS } from "../constants"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { GaugeIcon } from "lucide-react"

export function DifficultyBreakdownCard({ stats }: { stats: DifficultyStat[] }) {
  const badgeVariants: Record<string, "outline" | "secondary" | "default"> = {
    easy: "secondary",
    medium: "default",
    hard: "outline",
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
          <GaugeIcon className="size-4 text-primary" />
          Difficulty Breakdown
        </CardTitle>
        <CardDescription className="text-xs mt-0.5">
          Accuracy rate and volume across question complexity tiers
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-4 pt-2 pb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {stats.map(item => {
            const hasData = item.attempts > 0
            const accuracyPct =
              item.accuracyRate != null ? Math.round(item.accuracyRate * 100) : 0

            return (
              <div
                key={item.difficulty}
                className="p-3 rounded-lg border bg-card/60 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <Badge
                    variant={badgeVariants[item.difficulty] ?? "outline"}
                    className="capitalize text-xs font-semibold px-2 py-0.5"
                  >
                    {DIFFICULTY_LABELS[item.difficulty]}
                  </Badge>
                  <span className="text-xs text-muted-foreground font-medium">
                    {item.attempts} {item.attempts === 1 ? "attempt" : "attempts"}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-muted-foreground">Accuracy:</span>
                    <span className="font-semibold text-foreground">
                      {hasData ? `${accuracyPct}%` : "No data"}
                    </span>
                  </div>
                  <Progress value={accuracyPct} className="h-1.5" />
                </div>

                <div className="flex items-baseline justify-between text-xs pt-1 border-t">
                  <span className="text-muted-foreground">Avg Score:</span>
                  <span className="font-mono font-medium text-foreground">
                    {item.avgScore != null ? `${item.avgScore.toFixed(1)} / 10` : "—"}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
