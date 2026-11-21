"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { DateRange, DATE_RANGES, DOMAIN_LABELS } from "../constants"
import { QuestionBankDomain, questionBankDomains } from "@/drizzle/schema/questionBankEnums"
import { CalendarIcon, FilterIcon, GlobeIcon, XIcon } from "lucide-react"

const RANGE_LABELS: Record<DateRange, string> = {
  "7d": "7 days",
  "30d": "30 days",
  all: "All time",
}

export function DashboardFilters({
  currentRange,
  currentDomain,
  activeTimezone,
}: {
  currentRange: DateRange
  currentDomain?: QuestionBankDomain
  activeTimezone: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const setFilter = (updates: { range?: DateRange; domain?: string | null }) => {
    const params = new URLSearchParams(searchParams.toString())

    if (updates.range !== undefined) {
      if (updates.range === "30d") {
        params.delete("range")
      } else {
        params.set("range", updates.range)
      }
    }

    if (updates.domain !== undefined) {
      if (!updates.domain || updates.domain === "all") {
        params.delete("domain")
      } else {
        params.set("domain", updates.domain)
      }
    }

    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  const clearDomain = () => {
    setFilter({ domain: null })
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b">
      {/* Filters: Range & Domain */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Date Range Toggle */}
        <div className="flex items-center rounded-lg border bg-muted/40 p-1">
          <CalendarIcon className="size-4 ml-1.5 mr-1 text-muted-foreground" />
          {DATE_RANGES.map(range => {
            const isSelected = currentRange === range
            return (
              <Button
                key={range}
                type="button"
                variant={isSelected ? "default" : "ghost"}
                size="sm"
                onClick={() => setFilter({ range })}
                className="h-7 px-3 text-xs cursor-pointer font-medium"
              >
                {RANGE_LABELS[range]}
              </Button>
            )
          })}
        </div>

        {/* Domain Select */}
        <div className="flex items-center gap-2">
          <Select
            value={currentDomain ?? "all"}
            onValueChange={val => setFilter({ domain: val })}
          >
            <SelectTrigger className="h-9 min-w-[180px] text-xs cursor-pointer bg-background">
              <FilterIcon className="size-3.5 mr-1 text-muted-foreground" />
              <SelectValue placeholder="All domains" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                All domains
              </SelectItem>
              {questionBankDomains.map(d => (
                <SelectItem key={d} value={d} className="text-xs">
                  {DOMAIN_LABELS[d]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {currentDomain && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearDomain}
              className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
              title="Clear domain filter"
            >
              <XIcon className="size-3.5 mr-1" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Timezone display */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground self-start sm:self-center">
        <GlobeIcon className="size-3.5 text-muted-foreground/70" />
        <span>Timezone:</span>
        <span className="font-mono text-foreground font-medium">
          {activeTimezone}
        </span>
      </div>
    </div>
  )
}
