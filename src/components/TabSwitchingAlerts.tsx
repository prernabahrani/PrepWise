"use client"

import { AlertTriangle, Clock } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

interface TabSwitchingAlertsProps {
  alerts: Array<{
    id: string
    timestamp: Date
    message: string
  }>
  alertCount: number
  maxAlerts: number
  isInterviewEnded: boolean
  className?: string
}

export function TabSwitchingAlerts({
  alerts,
  alertCount,
  maxAlerts,
  isInterviewEnded,
  className,
}: TabSwitchingAlertsProps) {
  if (alerts.length === 0) return null

  return (
    <div className={cn("space-y-4", className)}>
      {/* Alert Count Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-orange-500" />
          <span className="text-sm font-medium">Tab Switching Alerts</span>
        </div>
        <Badge
          variant={isInterviewEnded ? "destructive" : alertCount >= maxAlerts - 1 ? "destructive" : "secondary"}
          className="text-xs"
        >
          {alertCount}/{maxAlerts}
        </Badge>
      </div>

      {/* Current Status Alert */}
      {alertCount > 0 && (
        <Alert className={cn(
          alertCount >= maxAlerts ? "border-red-200 bg-red-50" :
          alertCount >= maxAlerts - 1 ? "border-orange-200 bg-orange-50" :
          "border-yellow-200 bg-yellow-50"
        )}>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle className="text-sm">
            {isInterviewEnded
              ? "Interview Terminated"
              : `Warning ${alertCount}/${maxAlerts}`
            }
          </AlertTitle>
          <AlertDescription className="text-xs">
            {isInterviewEnded
              ? "Maximum tab switching alerts reached. Interview has been automatically terminated."
              : "Please stay focused on the interview. Switching tabs may result in automatic termination."
            }
          </AlertDescription>
        </Alert>
      )}

      {/* Alert History */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground">
            Alert History
          </div>
          <ScrollArea className="h-32 w-full rounded-md border p-2">
            <div className="space-y-2">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-start gap-2 text-xs p-2 rounded bg-muted/50"
                >
                  <Clock className="h-3 w-3 mt-0.5 text-muted-foreground flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{alert.message}</div>
                    <div className="text-muted-foreground">
                      {alert.timestamp.toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  )
}