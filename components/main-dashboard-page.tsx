"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useStore } from "@/lib/store"
import type { Complaint, ComplaintStatus, Operation } from "@/lib/types"
import { operationStats } from "@/lib/stats"
import { PageHeader } from "@/components/shared"
import { StatCards } from "@/components/dashboard/stat-cards"
import { OverviewCharts } from "@/components/dashboard/overview-charts"
import { RecentOperations } from "@/components/dashboard/recent-operations"
import { Button } from "@/components/ui/button"
import { FilePlus2 } from "lucide-react"

function toDashboardOperation(item: Complaint): Operation {
  const status: Operation["status"] = item.status === "NEW"
    ? "جديدة"
    : item.status === "IN_PROGRESS"
      ? "طور المعالجة"
      : "مغلقة"

  return {
    id: item.id,
    operationNo: item.referenceNo,
    type: item.category,
    status,
    branch: item.branch ?? "",
    channel: item.channel ?? "",
    phone: item.citizenPhone ?? "",
    name: item.citizenName ?? "",
    gender: "",
    capacity: "",
    province: item.location ?? "",
    subject: item.title,
    description: item.description,
    attachments: [],
    sensitivity: item.sensitivity ?? undefined,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt ?? item.createdAt,
  }
}

export function MainDashboardPage() {
  const { isAdmin } = useStore()
  const [complaints, setComplaints] = useState<Complaint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    const controller = new AbortController()
    async function loadDashboard() {
      setLoading(true)
      setError("")
      try {
        const response = await fetch("/api/complaints", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        })
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "تعذر تحميل بيانات لوحة التحكم.")
        setComplaints(Array.isArray(payload.complaints) ? payload.complaints : [])
      } catch (cause) {
        if (controller.signal.aborted) return
        setComplaints([])
        setError(cause instanceof Error ? cause.message : "تعذر تحميل بيانات لوحة التحكم.")
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void loadDashboard()
    return () => controller.abort()
  }, [])

  const operations = useMemo(() => complaints.map(toDashboardOperation), [complaints])
  const stats = useMemo(() => operationStats(operations), [operations])

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="لوحة التحكم"
        description={isAdmin ? "نظرة عامة على جميع الفروع" : "نظرة عامة على عمليات فرعك"}
        action={
          <Button render={<Link href="/operations/new" />} className="gap-2">
            <FilePlus2 className="size-4" />
            إدخال عملية جديدة
          </Button>
        }
      />
      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {loading ? (
        <div className="rounded-xl border bg-white p-8 text-center text-sm text-muted-foreground">جارٍ تحميل المؤشرات من قاعدة البيانات...</div>
      ) : (
        <div className="flex flex-col gap-6">
          <StatCards {...stats} />
          <OverviewCharts ops={operations} />
          <RecentOperations ops={operations} />
        </div>
      )}
    </div>
  )
}