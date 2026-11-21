"use client"

import { InterviewRatingsResult } from "../queries"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart"
import {
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts"
import { MicIcon } from "lucide-react"

const ratingChartConfig = {
  rating: {
    label: "Rating",
    color: "var(--color-chart-3)",
  },
} satisfies ChartConfig

function formatRatingDate(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    })
  } catch {
    return dateStr
  }
}

export function InterviewRatingsCard({ data }: { data: InterviewRatingsResult }) {
  const totalInterviews = data.ratedPoints.length + data.unratedCount
  if (totalInterviews === 0) return null

  const hasChart = data.ratedPoints.length >= 2
  const singlePoint = data.ratedPoints.length === 1 ? data.ratedPoints[0] : null

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
              <MicIcon className="size-4 text-chart-3" />
              Voice Interview Ratings
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Evaluated performance ratings from AI voice mock interviews (0–10 scale)
            </CardDescription>
          </div>
          {data.avgRating != null && (
            <div className="text-right">
              <span className="text-[10px] text-muted-foreground uppercase block font-medium">
                Average
              </span>
              <span className="text-sm font-bold font-mono text-foreground">
                {data.avgRating.toFixed(1)}/10
              </span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-4 pt-2 pb-4">
        {hasChart ? (
          <div
            role="region"
            aria-label="Voice interview ratings chart"
            tabIndex={0}
            className="w-full focus:outline-hidden"
          >
            <ChartContainer
              config={ratingChartConfig}
              className="h-[180px] w-full"
              aria-label="Line chart showing voice mock interview ratings over time"
            >
              <LineChart
                data={data.ratedPoints}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  className="stroke-border/40"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatRatingDate}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  className="text-[10px] fill-muted-foreground"
                />
                <YAxis
                  domain={[0, 10]}
                  ticks={[0, 2, 4, 6, 8, 10]}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  className="text-[10px] fill-muted-foreground"
                />
                <ChartTooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const p = payload[0].payload
                    return (
                      <div className="rounded-lg border bg-background p-2.5 shadow-md text-xs space-y-0.5">
                        <p className="font-semibold text-foreground">
                          {formatRatingDate(p.date)}
                        </p>
                        <div className="flex items-center gap-2">
                          <span className="size-2 rounded-full bg-chart-3" />
                          <span className="text-muted-foreground">Rating:</span>
                          <span className="font-bold text-foreground">
                            {p.rating.toFixed(1)} / 10
                          </span>
                        </div>
                      </div>
                    )
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="rating"
                  stroke="var(--color-chart-3)"
                  strokeWidth={2}
                  dot={{ r: 4, fill: "var(--color-chart-3)" }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ChartContainer>
          </div>
        ) : singlePoint ? (
          <div className="p-4 rounded-lg border bg-card/60 flex items-center justify-between text-xs">
            <div>
              <p className="font-medium text-foreground">
                1 rated voice interview on record ({formatRatingDate(singlePoint.date)})
              </p>
              <p className="text-muted-foreground text-[11px] mt-0.5">
                Complete at least 2 mock interviews to visualize your speech rating progression.
              </p>
            </div>
            <div className="text-lg font-bold font-mono text-primary">
              {singlePoint.rating.toFixed(1)}/10
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-lg border border-dashed bg-muted/20 text-xs text-muted-foreground text-center">
            {totalInterviews} voice interview(s) recorded, but numeric ratings have not yet been evaluated.
          </div>
        )}

        {/* Unrated interviews note */}
        {data.unratedCount > 0 && (
          <p className="text-[11px] text-muted-foreground italic">
            * Note: {data.unratedCount} voice interview(s) without numeric evaluation are excluded from the rating trend.
          </p>
        )}

        {/* Accessible Data Table Fallback */}
        {data.ratedPoints.length > 0 && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer font-medium hover:text-foreground">
              View interview ratings table
            </summary>
            <div className="overflow-x-auto mt-2 border rounded-md">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">
                  Voice interview ratings history table
                </caption>
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th scope="col" className="p-2">Date</th>
                    <th scope="col" className="p-2">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.ratedPoints.map((p, idx) => (
                    <tr key={idx} className="hover:bg-muted/20">
                      <td className="p-2">{formatRatingDate(p.date)}</td>
                      <td className="p-2 font-mono font-medium">
                        {p.rating.toFixed(1)} / 10
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  )
}
