"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart"
import { TrendPoint } from "../queries"
import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts"
import { TrendingUpIcon, InfoIcon } from "lucide-react"

const chartConfig = {
  avgScore: {
    label: "Avg Score",
    color: "var(--color-chart-1)",
  },
} satisfies ChartConfig

function formatBucketDate(bucket: string): string {
  try {
    const d = new Date(bucket)
    if (isNaN(d.getTime())) return bucket
    // If it has hours (e.g. 7d range or intra-day)
    if (bucket.includes(":") || bucket.includes("T")) {
      return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
      })
    }
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    })
  } catch {
    return bucket
  }
}

export function ScoreTrendCard({ points }: { points: TrendPoint[] }) {
  const hasData = points.length > 0
  const isSinglePoint = points.length === 1

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
              <TrendingUpIcon className="size-4 text-primary" />
              Score Progression Over Time
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Average question score (0–10) across completed practice sessions
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pb-4">
        {!hasData ? (
          <div className="h-[260px] flex flex-col items-center justify-center text-center p-6 border border-dashed rounded-lg bg-muted/20">
            <TrendingUpIcon className="size-8 text-muted-foreground/40 mb-2" />
            <p className="text-sm font-medium text-foreground">
              No trend data available
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              Complete practice sessions within the selected time window to track your score progression.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {isSinglePoint && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 px-3 py-2 rounded-md">
                <InfoIcon className="size-4 text-primary shrink-0" />
                <span>
                  Showing 1 completed data point. Complete sessions on multiple days to view a continuous progression trend.
                </span>
              </div>
            )}

            <div
              role="region"
              aria-label="Score progression chart"
              tabIndex={0}
              className="w-full focus:outline-hidden"
            >
              <ChartContainer
                config={chartConfig}
                className="h-[260px] w-full"
                aria-label="Area chart showing average score progression over time"
              >
                <AreaChart
                  data={points}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor="var(--color-chart-1)"
                        stopOpacity={0.4}
                      />
                      <stop
                        offset="95%"
                        stopColor="var(--color-chart-1)"
                        stopOpacity={0.0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    className="stroke-border/40"
                  />
                  <XAxis
                    dataKey="bucketStart"
                    tickFormatter={formatBucketDate}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    className="text-[11px] fill-muted-foreground"
                  />
                  <YAxis
                    domain={[0, 10]}
                    ticks={[0, 2, 4, 6, 8, 10]}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    className="text-[11px] fill-muted-foreground"
                  />
                  <ChartTooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const data = payload[0].payload as TrendPoint
                      return (
                        <div className="rounded-lg border bg-background p-2.5 shadow-md text-xs space-y-1">
                          <p className="font-semibold text-foreground">
                            {formatBucketDate(data.bucketStart)}
                          </p>
                          <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-primary" />
                            <span className="text-muted-foreground">Avg Score:</span>
                            <span className="font-bold text-foreground">
                              {data.avgScore.toFixed(1)} / 10
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-foreground pt-1 border-t space-y-0.5">
                            <div>Attempts: {data.attempts}</div>
                            <div>Sessions: {data.sessions}</div>
                          </div>
                        </div>
                      )
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="avgScore"
                    stroke="var(--color-chart-1)"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#scoreFill)"
                    dot={
                      isSinglePoint
                        ? {
                            r: 6,
                            fill: "var(--color-chart-1)",
                            stroke: "var(--color-background)",
                            strokeWidth: 2,
                          }
                        : false
                    }
                    activeDot={{ r: 5, strokeWidth: 1.5 }}
                  />
                </AreaChart>
              </ChartContainer>
            </div>

            {/* Accessible Data Table Fallback */}
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer font-medium hover:text-foreground">
                View data table fallback
              </summary>
              <div className="overflow-x-auto mt-2 border rounded-md">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">
                    Score trend table listing bucket start, average score, attempts, and sessions count
                  </caption>
                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th scope="col" className="p-2">Period</th>
                      <th scope="col" className="p-2">Avg Score</th>
                      <th scope="col" className="p-2">Attempts</th>
                      <th scope="col" className="p-2">Sessions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {points.map((p, idx) => (
                      <tr key={idx} className="hover:bg-muted/20">
                        <td className="p-2">{formatBucketDate(p.bucketStart)}</td>
                        <td className="p-2 font-mono font-medium">
                          {p.avgScore.toFixed(1)} / 10
                        </td>
                        <td className="p-2">{p.attempts}</td>
                        <td className="p-2">{p.sessions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
