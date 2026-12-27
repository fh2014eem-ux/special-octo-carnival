"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Bell } from "lucide-react"

type NotificationSummary = {
  total: number
  external: Record<string, number>
  operations: number
  inventory: number
}

const MODULES = [
  { key: "OPERATIONS", label: "استقبال العمليات", href: "/intake/operations" },
  { key: "FIELD_ADMINISTRATION", label: "الإدارة الميدانية", href: "/intake/field-administration" },
  { key: "AWARENESS_REPORT", label: "تقارير التوعية", href: "/intake/awareness-reports" },
  { key: "BOX_OPENING_MINUTES", label: "محاضر فتح الصناديق", href: "/intake/box-opening-minutes" },
  { key: "MONITORING", label: "المتابعة والتقييم", href: "/intake/monitoring" },
  { key: "INVENTORY", label: "طلبات المخزون الواردة", href: "/intake/inventory" },
]

export function IntakeNotificationBell() {
  const [summary, setSummary] = useState<NotificationSummary>({ total: 0, external: {}, operations: 0, inventory: 0 })
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = await fetch("/api/notifications", { credentials: "same-origin", cache: "no-store" })
        if (!response.ok) return
        const data = await response.json()
        if (!active) return
        setSummary({
          total: Number.isFinite(data.total) ? data.total : 0,
          external: data.external && typeof data.external === "object" ? data.external : {},
          operations: Number.isFinite(data.operations) ? data.operations : 0,
          inventory: Number.isFinite(data.inventory) ? data.inventory : 0,
        })
      } catch { /* keep the last confirmed counts */ }
    }
    void load()
    const interval = window.setInterval(() => void load(), 60000)
    return () => { active = false; window.clearInterval(interval) }
  }, [])

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`الإشعارات والعناصر التي تحتاج إجراء: ${summary.total}`}
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="relative inline-flex size-10 items-center justify-center rounded-lg border hover:bg-muted"
      >
        <Bell className="size-5" />
        {summary.total > 0 && <span className="absolute -left-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white">{summary.total > 99 ? "99+" : summary.total}</span>}
      </button>
      {open && (
        <div className="absolute left-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border bg-background p-3 text-right shadow-xl" dir="rtl">
          <div className="mb-2 flex items-center justify-between border-b pb-2">
            <span className="font-bold text-sm">الإشعارات التي تحتاج إجراء</span>
            <span className="rounded-full bg-muted px-2 py-1 text-xs font-bold">{summary.total}</span>
          </div>
          <div className="space-y-1">
            {MODULES.map(item => {
              const count = Number(summary.external[item.key] || 0)
              return (
                <Link key={item.key} href={item.href} onClick={() => setOpen(false)} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-muted">
                  <span>{item.label}</span>
                  <span className="min-w-7 rounded-full bg-muted px-2 py-1 text-center text-xs font-bold tabular-nums">{count}</span>
                </Link>
              )
            })}
            <Link href="/operations" onClick={() => setOpen(false)} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-muted">
              <span>عمليات داخلية للمراجعة أو الاستكمال</span>
              <span className="min-w-7 rounded-full bg-muted px-2 py-1 text-center text-xs font-bold tabular-nums">{summary.operations}</span>
            </Link>
            <Link href="/intake/inventory" onClick={() => setOpen(false)} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-muted">
              <span>طلبات المخزون بانتظار القرار</span>
              <span className="min-w-7 rounded-full bg-muted px-2 py-1 text-center text-xs font-bold tabular-nums">{summary.inventory}</span>
            </Link>
          </div>
          <Link href="/intake" onClick={() => setOpen(false)} className="mt-3 block rounded-lg bg-primary px-3 py-2 text-center text-sm font-semibold text-primary-foreground">
            فتح مركز الاستقبال
          </Link>
        </div>
      )}
    </div>
  )
}
