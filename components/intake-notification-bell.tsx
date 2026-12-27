"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Bell } from "lucide-react"

export function IntakeNotificationBell() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = await fetch("/api/notifications", { credentials: "same-origin", cache: "no-store" })
        if (!response.ok) return
        const data = await response.json()
        if (active) setCount(Number.isFinite(data.total) ? data.total : 0)
      } catch { /* keep the last confirmed count */ }
    }
    void load()
    const interval = window.setInterval(() => void load(), 60000)
    return () => { active = false; window.clearInterval(interval) }
  }, [])
  return (
    <Link href="/intake" aria-label={`الإشعارات والمدخلات التي تحتاج إجراء: ${count}`} className="relative inline-flex size-10 items-center justify-center rounded-lg border hover:bg-muted">
      <Bell className="size-5" />
      {count > 0 && <span className="absolute -left-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white">{count > 99 ? "99+" : count}</span>}
    </Link>
  )
}
