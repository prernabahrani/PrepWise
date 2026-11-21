"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"

/**
 * TimezoneSync:
 * Syncs the browser's IANA timezone with the server via the `tz` cookie.
 * 
 * IMPORTANT: The timezone (`tz`) is part of the analytics cache key and PostgreSQL
 * aggregation time bucketing (e.g., date_trunc at user's local timezone).
 * When missing or differing from client's detected timezone, we set the cookie
 * (path=/, max-age 1 year, SameSite=Lax) and trigger `router.refresh()` once.
 */
export function TimezoneSync({ serverTz }: { serverTz: string }) {
  const router = useRouter()
  const refreshedRef = useRef(false)

  useEffect(() => {
    if (refreshedRef.current) return

    try {
      const clientTz = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (!clientTz) return

      // Validate timezone name
      new Intl.DateTimeFormat(undefined, { timeZone: clientTz })

      if (clientTz !== serverTz) {
        refreshedRef.current = true
        // Set cookie: 1 year expiry, SameSite=Lax
        document.cookie = `tz=${encodeURIComponent(clientTz)}; path=/; max-age=31536000; SameSite=Lax`
        router.refresh()
      }
    } catch {
      // Fallback silently if browser environment has non-standard timezone
    }
  }, [serverTz, router])

  return null
}
