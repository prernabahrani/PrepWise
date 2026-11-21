import Link from "next/link"
import { WeakAreasResult } from "../queries"
import { DOMAIN_LABELS, MIN_ATTEMPTS_FOR_WEAK_AREA } from "../constants"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { AlertTriangleIcon, ArrowRightIcon, KeyRoundIcon, TargetIcon } from "lucide-react"

export function WeakAreasCard({ data }: { data: WeakAreasResult }) {
  const hasWeakTopics =
    data.weakDomains.length > 0 || data.weakSubtopics.length > 0
  const hasKeywords = data.topMissedKeywords.length > 0

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold tracking-tight flex items-center gap-2">
            <AlertTriangleIcon className="size-4 text-warning" />
            Focus Areas & Keyword Gaps
          </CardTitle>
          <span className="text-xs text-muted-foreground">
            Min. {MIN_ATTEMPTS_FOR_WEAK_AREA} attempts required
          </span>
        </div>
        <CardDescription className="text-xs mt-0.5">
          Topics and concepts where your average score is lowest, with targeted drill links
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-5 pt-2 pb-4">
        {/* Section 1: Weak Domains & Subtopics */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <TargetIcon className="size-3.5" />
            Topic Weak Points
          </h4>

          {!hasWeakTopics ? (
            <div className="p-4 rounded-lg border border-dashed text-center text-xs text-muted-foreground bg-muted/20">
              Need at least {MIN_ATTEMPTS_FOR_WEAK_AREA} attempts per topic to analyse weak areas. Keep practicing!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Weak domains */}
              {data.weakDomains.map(d => (
                <div
                  key={d.domain}
                  className="flex items-center justify-between p-2.5 rounded-lg border bg-card/60 gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-foreground truncate block">
                      {DOMAIN_LABELS[d.domain]}
                    </span>
                    <div className="text-[11px] text-muted-foreground">
                      Avg: <span className="font-mono text-destructive font-medium">{d.avgScore.toFixed(1)}/10</span> • {d.attempts} attempts
                    </div>
                  </div>

                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2.5 shrink-0 cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                  >
                    <Link href={`/app/practice/new?domains=${d.domain}`}>
                      Practice
                      <ArrowRightIcon className="size-3 ml-1" />
                    </Link>
                  </Button>
                </div>
              ))}

              {/* Weak subtopics */}
              {data.weakSubtopics.map(s => (
                <div
                  key={`${s.domain}-${s.subtopic}`}
                  className="flex items-center justify-between p-2.5 rounded-lg border bg-card/60 gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-foreground truncate block">
                      {s.subtopic}
                    </span>
                    <div className="text-[11px] text-muted-foreground">
                      {DOMAIN_LABELS[s.domain]} • Avg:{" "}
                      <span className="font-mono text-destructive font-medium">
                        {s.avgScore.toFixed(1)}/10
                      </span>
                    </div>
                  </div>

                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2.5 shrink-0 cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                  >
                    <Link href={`/app/practice/new?domains=${s.domain}`}>
                      Practice
                      <ArrowRightIcon className="size-3 ml-1" />
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 2: Top Missed Keywords */}
        <div className="space-y-2.5 pt-2 border-t">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <KeyRoundIcon className="size-3.5" />
            Frequently Missed Keywords & Concepts
          </h4>

          {!hasKeywords ? (
            <p className="text-xs text-muted-foreground italic">
              No missed keyword patterns detected yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {data.topMissedKeywords.map(item => (
                <Link
                  key={`${item.primaryDomain}-${item.keyword}`}
                  href={`/app/practice/new?domains=${item.primaryDomain}`}
                  className="group inline-flex"
                  title={`Practice ${DOMAIN_LABELS[item.primaryDomain]} (missed ${item.count} times)`}
                >
                  <Badge
                    variant="secondary"
                    className="cursor-pointer text-xs py-1 px-2.5 group-hover:bg-primary group-hover:text-primary-foreground transition-colors"
                  >
                    <span>{item.keyword}</span>
                    <span className="ml-1.5 text-[10px] font-mono opacity-70">
                      ×{item.count}
                    </span>
                    <ArrowRightIcon className="size-2.5 ml-1 opacity-0 -mr-1 group-hover:opacity-100 group-hover:mr-0 transition-all" />
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
