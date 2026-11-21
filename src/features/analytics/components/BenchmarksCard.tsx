"use client"

import { BenchmarksResult } from "../queries"
import { DOMAIN_LABELS, MIN_ATTEMPTS_FOR_WEAK_AREA } from "../constants"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  XAxis,
  YAxis,
} from "recharts"
import { ScaleIcon, UsersIcon } from "lucide-react"

const benchmarkChartConfig = {
  userAvgScore: {
    label: "You",
    color: "var(--color-chart-1)",
  },
  platformAvgScore: {
    label: "Platform Average",
    color: "var(--color-chart-4)",
  },
} satisfies ChartConfig

export function BenchmarksCard({ data }: { data: BenchmarksResult }) {
  if (!data.hasAnyBenchmarkData) {
    return (
      <Card className="border-dashed bg-muted/20">
        <CardContent className="p-4 flex items-center gap-2.5 text-xs text-muted-foreground">
          <UsersIcon className="size-4 text-primary shrink-0" />
          <span>
            Platform comparison unavailable: not enough anonymous users active in this period yet.
          </span>
        </CardContent>
      </Card>
    )
  }

  const chartData = data.comparisons
    .filter(c => c.platformAvgScore !== null)
    .map(c => ({
      domain: c.domain,
      label: DOMAIN_LABELS[c.domain],
      userAvgScore: c.userAvgScore ?? 0,
      platformAvgScore: c.platformAvgScore ?? 0,
      userAttempts: c.userAttempts,
      qualifies: c.qualifiesForComparison,
      diff: c.diff,
    }))

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
            <ScaleIcon className="size-4 text-primary" />
            How You Compare
          </CardTitle>
          <span className="text-[11px] text-muted-foreground font-medium">
            Anonymous platform aggregate
          </span>
        </div>
        <CardDescription className="text-xs mt-0.5">
          Your average question scores compared with the anonymous platform-wide average
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-5 pt-2 pb-4">
        {/* Paired Bar Chart */}
        <div
          role="region"
          aria-label="Platform benchmark comparison chart"
          tabIndex={0}
          className="w-full focus:outline-hidden"
        >
          <ChartContainer
            config={benchmarkChartConfig}
            className="h-[220px] w-full"
            aria-label="Bar chart comparing your scores against the platform average"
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
                  const item = payload[0].payload
                  return (
                    <div className="rounded-lg border bg-background p-2.5 shadow-md text-xs space-y-1">
                      <p className="font-semibold text-foreground">
                        {item.label}
                      </p>
                      <div className="space-y-0.5 pt-1">
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-muted-foreground">Your Score:</span>
                          <span className="font-bold text-foreground">
                            {item.userAvgScore > 0
                              ? `${item.userAvgScore.toFixed(1)} / 10`
                              : "No data"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-muted-foreground">Platform Avg:</span>
                          <span className="font-bold text-chart-4">
                            {item.platformAvgScore.toFixed(1)} / 10
                          </span>
                        </div>
                        {item.qualifies && item.diff != null && (
                          <div className="pt-1 border-t text-[11px] font-medium text-foreground">
                            {item.diff > 0
                              ? `+${item.diff} above average`
                              : item.diff < 0
                              ? `${Math.abs(item.diff)} below average`
                              : "Matches average"}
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
                dataKey="userAvgScore"
                name="You"
                fill="var(--color-chart-1)"
                radius={[3, 3, 0, 0]}
              />
              <Bar
                dataKey="platformAvgScore"
                name="Platform Average"
                fill="var(--color-chart-4)"
                radius={[3, 3, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </div>

        {/* Per-domain summary insights */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {data.comparisons.map(c => {
            const domainName = DOMAIN_LABELS[c.domain]

            if (c.platformAvgScore === null) {
              return (
                <div
                  key={c.domain}
                  className="p-2 rounded-md border bg-muted/20 text-muted-foreground flex items-center justify-between"
                >
                  <span className="font-medium text-foreground">{domainName}</span>
                  <span className="text-[11px] italic">
                    Comparison unavailable: not enough users yet
                  </span>
                </div>
              )
            }

            if (c.userAttempts < MIN_ATTEMPTS_FOR_WEAK_AREA) {
              return (
                <div
                  key={c.domain}
                  className="p-2 rounded-md border bg-card/60 flex items-center justify-between"
                >
                  <span className="font-medium text-foreground">{domainName}</span>
                  <span className="text-[11px] text-muted-foreground">
                    Need ≥ {MIN_ATTEMPTS_FOR_WEAK_AREA} attempts ({c.userAttempts} so far)
                  </span>
                </div>
              )
            }

            const diff = c.diff ?? 0
            const isAhead = diff > 0
            const isBehind = diff < 0

            return (
              <div
                key={c.domain}
                className="p-2 rounded-md border bg-card/60 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-medium text-foreground block truncate">
                    {domainName}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    You: {c.userAvgScore?.toFixed(1) ?? "—"} • Platform: {c.platformAvgScore.toFixed(1)}
                  </span>
                </div>

                <span
                  className={`text-[11px] font-semibold shrink-0 ${
                    isAhead
                      ? "text-emerald-600 dark:text-emerald-400"
                      : isBehind
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-muted-foreground"
                  }`}
                >
                  {isAhead
                    ? `+${diff.toFixed(1)} above platform average`
                    : isBehind
                    ? `${Math.abs(diff).toFixed(1)} below platform average`
                    : "Matches platform average"}
                </span>
              </div>
            )
          })}
        </div>

        {/* Accessible Data Table Fallback */}
        <details className="mt-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium hover:text-foreground">
            View comparison data table
          </summary>
          <div className="overflow-x-auto mt-2 border rounded-md">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Comparative benchmarks table showing domain, your score, platform average, and delta
              </caption>
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th scope="col" className="p-2">Domain</th>
                  <th scope="col" className="p-2">Your Avg</th>
                  <th scope="col" className="p-2">Platform Avg</th>
                  <th scope="col" className="p-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.comparisons.map(c => (
                  <tr key={c.domain} className="hover:bg-muted/20">
                    <td className="p-2 font-medium">{DOMAIN_LABELS[c.domain]}</td>
                    <td className="p-2 font-mono">
                      {c.userAvgScore != null ? `${c.userAvgScore.toFixed(1)}/10` : "No data"}
                    </td>
                    <td className="p-2 font-mono">
                      {c.platformAvgScore != null ? `${c.platformAvgScore.toFixed(1)}/10` : "Unavailable"}
                    </td>
                    <td className="p-2">
                      {c.platformAvgScore === null
                        ? "Comparison unavailable"
                        : c.userAttempts < MIN_ATTEMPTS_FOR_WEAK_AREA
                        ? "Not enough attempts"
                        : c.diff != null && c.diff > 0
                        ? `+${c.diff.toFixed(1)} above`
                        : c.diff != null && c.diff < 0
                        ? `${c.diff.toFixed(1)} below`
                        : "Matches average"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        {/* Footnote */}
        <p className="text-[11px] text-muted-foreground/80 italic pt-1 border-t">
          * Anonymous aggregate of all users on this platform. Recalculated periodically with up to 1 hour cache staleness to maintain query performance.
        </p>
      </CardContent>
    </Card>
  )
}
