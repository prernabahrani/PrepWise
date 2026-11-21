"use client"

import { useEffect, useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  practiceSessionSetupSchema,
  PracticeSessionSetupInput,
} from "../schemas"
import { createPracticeSession, getAvailableQuestionCount } from "../actions"
import { QuestionBankDomain, questionBankDomains } from "@/drizzle/schema/questionBankEnums"
import { QuestionDifficulty, questionDifficulties } from "@/drizzle/schema/questionDifficulty"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { LoadingSwap } from "@/components/ui/loading-swap"
import { AlertCircleIcon, CheckIcon, ClockIcon, LayersIcon, SparklesIcon } from "lucide-react"

const DOMAIN_LABELS: Record<QuestionBankDomain, string> = {
  dsa: "Data Structures",
  algorithms: "Algorithms",
  os: "Operating Systems",
  dbms: "DBMS & SQL",
  networks: "Computer Networks",
  oop: "OOP & Design",
  hr: "Behavioral & HR",
}

const DIFFICULTY_LABELS: Record<QuestionDifficulty | "mixed", string> = {
  mixed: "Mixed Difficulty",
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
}

const TIME_OPTIONS = [
  { value: 60, label: "1 min" },
  { value: 120, label: "2 min" },
  { value: 180, label: "3 min" },
  { value: 300, label: "5 min" },
] as const

export function PracticeSetupForm({
  initialAvailableCount = 56,
  defaultDomains = "mixed",
  defaultDifficulty = "mixed",
}: {
  initialAvailableCount?: number
  defaultDomains?: QuestionBankDomain[] | "mixed"
  defaultDifficulty?: QuestionDifficulty | "mixed"
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [availableCount, setAvailableCount] = useState<number>(initialAvailableCount)
  const [isCheckingCount, setIsCheckingCount] = useState(false)

  const form = useForm<PracticeSessionSetupInput>({
    resolver: zodResolver(practiceSessionSetupSchema),
    defaultValues: {
      domains: defaultDomains,
      difficulty: defaultDifficulty,
      questionCount: 5,
      secondsPerQuestion: 120,
    },
  })

  const selectedDomains = form.watch("domains")
  const selectedDifficulty = form.watch("difficulty")
  const questionCount = form.watch("questionCount")
  const secondsPerQuestion = form.watch("secondsPerQuestion")

  // Check question pool count dynamically when domain or difficulty changes
  useEffect(() => {
    let cancelled = false
    setIsCheckingCount(true)

    const timer = setTimeout(async () => {
      try {
        const count = await getAvailableQuestionCount({
          domains: selectedDomains,
          difficulty: selectedDifficulty,
        })
        if (!cancelled) {
          setAvailableCount(count)
        }
      } catch {
        // Fallback on error
      } finally {
        if (!cancelled) {
          setIsCheckingCount(false)
        }
      }
    }, 200)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [selectedDomains, selectedDifficulty])

  const isPoolTooSmall = availableCount < questionCount
  const totalMinutes = Math.ceil((questionCount * secondsPerQuestion) / 60)

  const toggleDomain = (domain: QuestionBankDomain) => {
    if (selectedDomains === "mixed") {
      form.setValue("domains", [domain], { shouldValidate: true })
      return
    }

    const current = [...selectedDomains]
    const index = current.indexOf(domain)
    if (index > -1) {
      current.splice(index, 1)
      if (current.length === 0) {
        form.setValue("domains", "mixed", { shouldValidate: true })
      } else {
        form.setValue("domains", current, { shouldValidate: true })
      }
    } else {
      current.push(domain)
      if (current.length === questionBankDomains.length) {
        form.setValue("domains", "mixed", { shouldValidate: true })
      } else {
        form.setValue("domains", current, { shouldValidate: true })
      }
    }
  }

  const setMixedDomains = () => {
    form.setValue("domains", "mixed", { shouldValidate: true })
  }

  async function onSubmit(data: PracticeSessionSetupInput) {
    startTransition(async () => {
      const res = await createPracticeSession(data)
      if (res.error) {
        toast.error(res.message)
        return
      }

      toast.success("Practice session created!")
      router.push(`/app/practice/${res.sessionId}`)
    })
  }

  const isSubmitting = isPending || form.formState.isSubmitting

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
      {/* Domains Selection */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold tracking-tight">
            Topics / Domains
          </label>
          <span className="text-xs text-muted-foreground">
            Select one or more, or choose mixed
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={selectedDomains === "mixed" ? "default" : "outline"}
            onClick={setMixedDomains}
            className="rounded-full cursor-pointer transition-all"
          >
            <SparklesIcon className="mr-1.5 size-3.5" />
            Mixed (all domains)
          </Button>

          {questionBankDomains.map(d => {
            const isSelected =
              selectedDomains !== "mixed" && selectedDomains.includes(d)
            return (
              <Button
                key={d}
                type="button"
                size="sm"
                variant={isSelected ? "default" : "outline"}
                onClick={() => toggleDomain(d)}
                className="rounded-full cursor-pointer transition-all"
              >
                {isSelected && <CheckIcon className="mr-1.5 size-3.5" />}
                {DOMAIN_LABELS[d]}
              </Button>
            )
          })}
        </div>
      </div>

      {/* Difficulty Selection */}
      <div className="space-y-3">
        <label className="text-sm font-semibold tracking-tight">
          Difficulty
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(["mixed", ...questionDifficulties] as const).map(diff => {
            const isSelected = selectedDifficulty === diff
            return (
              <Button
                key={diff}
                type="button"
                variant={isSelected ? "default" : "outline"}
                onClick={() => form.setValue("difficulty", diff, { shouldValidate: true })}
                className="h-10 cursor-pointer justify-center"
              >
                {DIFFICULTY_LABELS[diff]}
              </Button>
            )
          })}
        </div>
      </div>

      {/* Question Count & Time per Question */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <label className="text-sm font-semibold tracking-tight flex items-center gap-1.5">
            <LayersIcon className="size-4 text-muted-foreground" />
            Number of Questions
          </label>
          <div className="grid grid-cols-2 gap-2">
            {([5, 10] as const).map(count => (
              <Button
                key={count}
                type="button"
                variant={questionCount === count ? "default" : "outline"}
                onClick={() => form.setValue("questionCount", count, { shouldValidate: true })}
                className="h-10 cursor-pointer"
              >
                {count} Questions
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <label className="text-sm font-semibold tracking-tight flex items-center gap-1.5">
            <ClockIcon className="size-4 text-muted-foreground" />
            Time Per Question
          </label>
          <div className="grid grid-cols-4 gap-2">
            {TIME_OPTIONS.map(opt => (
              <Button
                key={opt.value}
                type="button"
                variant={secondsPerQuestion === opt.value ? "default" : "outline"}
                onClick={() => form.setValue("secondsPerQuestion", opt.value, { shouldValidate: true })}
                className="h-10 cursor-pointer px-2"
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Summary Card & Validation Warnings */}
      <Card className="bg-muted/40 border-dashed">
        <CardContent className="pt-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-medium">Session Summary:</div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">
                {questionCount} questions
              </Badge>
              <Badge variant="outline">
                ~{totalMinutes} min total
              </Badge>
              <Badge variant="outline">
                {availableCount} available in pool
              </Badge>
            </div>
          </div>

          {isPoolTooSmall && !isCheckingCount && (
            <div className="flex items-center gap-2 text-destructive text-sm font-medium pt-1">
              <AlertCircleIcon className="size-4 shrink-0" />
              <span>
                Not enough questions available for this filter ({availableCount} in pool, {questionCount} requested). Please select broader topics or difficulty.
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Submit Button */}
      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting || isPoolTooSmall || isCheckingCount}
        className="w-full text-base font-semibold cursor-pointer"
      >
        <LoadingSwap isLoading={isSubmitting}>
          Start Practice Session
        </LoadingSwap>
      </Button>
    </form>
  )
}
