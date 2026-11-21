"use client"

import { useCallback, useRef, useState } from "react"

export interface TabAlertState {
  alerts: Array<{
    id: string
    timestamp: Date
    message: string
  }>
  count: number
  maxAlerts: number
  isInterviewEnded: boolean
}

export function useTabSwitching(
  onMaxAlertsReached: () => void,
  maxAlerts: number = 3,
  cooldownMs: number = 5000
) {
  const [alertState, setAlertState] = useState<TabAlertState>({
    alerts: [],
    count: 0,
    maxAlerts,
    isInterviewEnded: false,
  })

  const lastAlertTimeRef = useRef<number>(0)
  const isMonitoringRef = useRef<boolean>(false)

  const addAlert = useCallback(() => {
    const now = Date.now()

    // Check cooldown period
    if (now - lastAlertTimeRef.current < cooldownMs) {
      return
    }

    lastAlertTimeRef.current = now

    setAlertState(prev => {
      const newAlert = {
        id: `tab-switch-${now}`,
        timestamp: new Date(),
        message: "Tab switching detected - Please stay focused on the interview",
      }

      const newAlerts = [...prev.alerts, newAlert].slice(-10) // Keep last 10 alerts
      const newCount = prev.count + 1
      const isInterviewEnded = newCount >= maxAlerts

      if (isInterviewEnded && !prev.isInterviewEnded) {
        // Call the callback when max alerts are reached for the first time
        setTimeout(onMaxAlertsReached, 0)
      }

      return {
        ...prev,
        alerts: newAlerts,
        count: newCount,
        isInterviewEnded,
      }
    })
  }, [maxAlerts, cooldownMs, onMaxAlertsReached])

  const resetAlerts = useCallback(() => {
    setAlertState({
      alerts: [],
      count: 0,
      maxAlerts,
      isInterviewEnded: false,
    })
    lastAlertTimeRef.current = 0
  }, [maxAlerts])

  const startMonitoring = useCallback(() => {
    if (isMonitoringRef.current) return

    isMonitoringRef.current = true

    const handleVisibilityChange = () => {
      if (document.hidden) {
        addAlert()
      }
    }

    const handleBlur = () => {
      // Additional check for window blur (user clicked outside the tab)
      setTimeout(() => {
        if (document.hidden || !document.hasFocus()) {
          addAlert()
        }
      }, 100)
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)
    window.addEventListener("blur", handleBlur)

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      window.removeEventListener("blur", handleBlur)
      isMonitoringRef.current = false
    }
  }, [addAlert])

  const stopMonitoring = useCallback(() => {
    isMonitoringRef.current = false
  }, [])

  return {
    alertState,
    startMonitoring,
    stopMonitoring,
    resetAlerts,
  }
}