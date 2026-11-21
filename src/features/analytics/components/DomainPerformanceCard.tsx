"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart"
import { DomainStat } from "../queries"
import { DOMAIN_LABELS } from "../constants"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  XAxis,
  YAxis,
} from "recharts"
import { BarChart3Icon, LayersIcon } from "lucide-react"

const scoreChartConfig = {
  avgScore: {
    label: "Avg Score",
    color: "var(--color-chart-2)",
  },
} satisfies ChartConfig

const timeChartConfig = {
  avgResponseSeconds: {
    label: "Avg Response Time (s)",
    color: "var(--color-chart-3)",
  },
  avgTimeLimit: {
    label: "Time Limit (s)",
    color: "var(--color-chart-5)",
  },
} satisfies ChartConfig

export function DomainPerformanceCard({ domains }: { domains: DomainStat[] }) {
  const chartData = domains.map(d => ({
    domain: d.domain,
    label: DOMAIN_LABELS[d.domain],
    avgScore: d.avgScore ?? 0,
    attempts: d.attempts,
    accuracyRate: d.accuracyRate,
    hasData: d.attempts > 0,
    avgResponseSeconds: d.avgResponseSeconds ?? 0,
    avgTimeLimit: d.avgTimeLimit ?? 0,
  }))

  const hasAnyAttempts = domains.some(d => d.attempts > 0)

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
              <LayersIcon className="size-4 text-chart-2" />
              Domain Performance & Timing
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Score benchmarks and response speed vs limit across core engineering domains
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-6 pb-4">
        {!hasAnyAttempts ? (
          <div className="h-[260px] flex flex-col items-center justify-center text-center p-6 border border-dashed rounded-lg bg-muted/20">
            <BarChart3Icon className="size-8 text-muted-foreground/40 mb-2" />
            <p className="text-sm font-medium text-foreground">
              No domain activity yet
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              Complete practice questions to see your strengths and timing across all 7 CS domains.
            </p>
          </div>
        ) : (
          <>
            {/* Chart 1: Average Score per Domain */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Average Score (0–10)</span>
                <span>Attempts shown in tooltip</span>
              </div>

              <div
                role="region"
                aria-label="Domain score chart"
                tabIndex={0}
                className="w-full focus:outline-hidden"
              >
                <ChartContainer
                  config={scoreChartConfig}
                  className="h-[220px] w-full"
                  aria-label="Bar chart showing average scores across technical domains"
                >
                  <BarChart
                    data={chartData}
                    margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      className="stroke-border/40"
                    />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      className="text-[10px] fill-muted-foreground"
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
                        const data = payload[0].payload
                        return (
                          <div className="rounded-lg border bg-background p-2.5 shadow-md text-xs space-y-1">
                            <p className="font-semibold text-foreground">
                              {data.label}
                            </p>
                            {data.hasData ? (
                              <>
                                <div className="flex items-center gap-2">
                                  <span className="size-2 rounded-full bg-chart-2" />
                                  <span className="text-muted-foreground">
                                    Avg Score:
                                  </span>
                                  <span className="font-bold text-foreground">
                                    {data.avgScore.toFixed(1)} / 10
                                  </span>
                                </div>
                                <div className="text-[11px] text-muted-foreground pt-1 border-t space-y-0.5">
                                  <div>Attempts: {data.attempts}</div>
                                  <div>
                                    Accuracy:{" "}
                                    {data.accuracyRate != null
                                      ? `${Math.round(data.accuracyRate * 100)}%`
                                      : "—"}
                                  </div>
                                </div>
                              </>
                            ) : (
                              <p className="text-muted-foreground italic">
                                No questions attempted in this domain
                              </p>
                            )}
                          </div>
                        )
                      }}
                    />
                    <Bar
                      dataKey="avgScore"
                      fill="var(--color-chart-2)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ChartContainer>
              </div>
            </div>

            {/* Chart 2: Average Response Time vs Time Limit */}
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Response Time vs Time Limit (Seconds)</span>
                <span>Speed Efficiency</span>
              </div>

              <div
                role="region"
                aria-label="Response time comparison chart"
                tabIndex={0}
                className="w-full focus:outline-hidden"
              >
                <ChartContainer
                  config={timeChartConfig}
                  className="h-[200px] w-full"
                  aria-label="Bar chart comparing average response time against time limit"
                >
                  <BarChart
                    data={chartData.filter(d => d.hasData)}
                    margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      className="stroke-border/40"
                    />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      className="text-[10px] fill-muted-foreground"
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      className="text-[11px] fill-muted-foreground"
                    />
                    <ChartTooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const data = payload[0].payload
                        return (
                          <div className="rounded-lg border bg-background p-2.5 shadow-md text-xs space-y-1">
                            <p className="font-semibold text-foreground">
                              {data.label}
                            </p>
                            <div className="text-[11px] space-y-0.5">
                              <div>Avg Response: {data.avgResponseSeconds}s</div>
                              <div>Time Limit: {data.avgTimeLimit}s</div>
                              {data.avgTimeLimit > 0 && (
                                <div className="text-muted-foreground">
                                  Used:{" "}
                                  {Math.round(
                                    (data.avgResponseSeconds / data.avgTimeLimit) * 100
                                  )}
                                  % of limit
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      }}
                    />
                    <Legend
                      verticalAlign="top"
                      height={28}
                      wrapperStyle={{ fontSize: "11px" }}
                    />
                    <Bar
                      dataKey="avgResponseSeconds"
                      name="Avg Response (s)"
                      fill="var(--color-chart-3)"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="avgTimeLimit"
                      name="Time Limit (s)"
                      fill="var(--color-chart-5)"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ChartContainer>
              </div>
            </div>

            {/* Accessible Data Table Fallback */}
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer font-medium hover:text-foreground">
                View domain breakdown data table
              </summary>
              <div className="overflow-x-auto mt-2 border rounded-md">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">
                    Domain performance table showing score, attempts, accuracy rate, average response seconds, and time limit
                  </caption>
                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th scope="col" className="p-2">Domain</th>
                      <th scope="col" className="p-2">Avg Score</th>
                      <th scope="col" className="p-2">Attempts</th>
                      <th scope="col" className="p-2">Accuracy</th>
                      <th scope="col" className="p-2">Avg Time</th>
                      <th scope="col" className="p-2">Limit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {domains.map(d => (
                      <tr key={d.domain} className="hover:bg-muted/20">
                        <td className="p-2 font-medium">
                          {DOMAIN_LABELS[d.domain]}
                        </td>
                        <td className="p-2 font-mono">
                          {d.avgScore != null ? `${d.avgScore.toFixed(1)}/10` : "No data"}
                        </td>
                        <td className="p-2">{d.attempts}</td>
                        <td className="p-2">
                          {d.accuracyRate != null
                            ? `${Math.round(d.accuracyRate * 100)}%`
                            : "—"}
                        </td>
                        <td className="p-2">
                          {d.avgResponseSeconds != null ? `${d.avgResponseSeconds}s` : "—"}
                        </td>
                        <td className="p-2">
                          {d.avgTimeLimit != null ? `${d.avgTimeLimit}s` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  )
}
