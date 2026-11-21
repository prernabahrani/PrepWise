import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { BotIcon } from "lucide-react"

export function AiQuestionsCard({
  data,
}: {
  data: {
    avgScore: number | null
    attempts: number
    accuracyRate: number | null
  }
}) {
  if (data.attempts === 0) return null

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
            <BotIcon className="size-4 text-primary" />
            Job-Specific AI Practice Questions
          </CardTitle>
          <span className="text-xs text-muted-foreground font-medium">
            Tailored to your job descriptions
          </span>
        </div>
        <CardDescription className="text-xs">
          Performance metrics on customized interview questions generated specifically for your target roles.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3 rounded-lg border bg-background/80">
            <span className="text-xs text-muted-foreground block">
              Graded Questions
            </span>
            <span className="text-xl font-bold text-foreground">
              {data.attempts}
            </span>
          </div>

          <div className="p-3 rounded-lg border bg-background/80">
            <span className="text-xs text-muted-foreground block">
              Average Score
            </span>
            <span className="text-xl font-bold text-foreground">
              {data.avgScore != null ? `${data.avgScore.toFixed(1)}/10` : "—"}
            </span>
          </div>

          <div className="p-3 rounded-lg border bg-background/80">
            <span className="text-xs text-muted-foreground block">
              Accuracy Rate
            </span>
            <span className="text-xl font-bold text-foreground">
              {data.accuracyRate != null
                ? `${Math.round(data.accuracyRate * 100)}%`
                : "—"}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
