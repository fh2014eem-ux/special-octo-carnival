"use client"

import React, { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { BellRing, Clock3, AlertTriangle, CheckCircle2 } from "lucide-react"
import type { Complaint, ComplaintStatus } from "@/lib/types"
import { statusLabels } from "@/lib/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const CLOSED_STATUSES = new Set<ComplaintStatus>(["CLOSED", "RESOLVED", "REJECTED"])
const SLA_DAYS = 14

type AlertOperation = Complaint & { due: Date; remaining: number; level: string }

export default function AlertsPage() {
  const [complaints, setComplaints] = useState<Complaint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    const controller = new AbortController()
    async function loadAlerts() {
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
        if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "تعذر تحميل العمليات للتنبيهات.")
        setComplaints(Array.isArray(payload.complaints) ? payload.complaints : [])
      } catch (cause) {
        if (controller.signal.aborted) return
        setComplaints([])
        setError(cause instanceof Error ? cause.message : "تعذر تحميل العمليات للتنبيهات.")
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void loadAlerts()
    return () => controller.abort()
  }, [])

  const alerts = useMemo<AlertOperation[]>(() => {
    const now = Date.now()
    return complaints
      .filter(operation => !CLOSED_STATUSES.has(operation.status))
      .map(operation => {
        const due = new Date(new Date(operation.createdAt).getTime() + SLA_DAYS * 86400000)
        const remaining = Math.ceil((due.getTime() - now) / 86400000)
        return { ...operation, due, remaining, level: remaining < 0 ? "متأخرة" : remaining <= 3 ? "قريبة الاستحقاق" : "ضمن المدة" }
      })
      .filter(operation => operation.level !== "ضمن المدة")
      .sort((a, b) => a.remaining - b.remaining)
  }, [complaints])

  const overdue = alerts.filter(alert => alert.remaining < 0).length
  const dueSoon = alerts.length - overdue

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 text-right sm:p-6" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-black"><BellRing className="size-5" /> إدارة التنبيهات والتأخير</h1>
          <p className="mt-1 text-sm text-muted-foreground">متابعة العمليات القريبة من موعد الاستحقاق والمتجاوزة للمدة.</p>
        </div>
        <Link href="/operations" className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-100">عرض سجل العمليات</Link>
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">إجمالي التنبيهات</p><p className="mt-1 text-2xl font-black">{loading ? "—" : alerts.length}</p></div><BellRing className="size-8 text-slate-500" /></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">قريبة الاستحقاق</p><p className="mt-1 text-2xl font-black">{loading ? "—" : dueSoon}</p></div><Clock3 className="size-8 text-amber-600" /></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">متأخرة</p><p className="mt-1 text-2xl font-black">{loading ? "—" : overdue}</p></div><AlertTriangle className="size-8 text-red-600" /></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">قائمة التنبيهات النشطة</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <p className="p-4 text-sm text-muted-foreground">جارٍ تحميل التنبيهات من قاعدة البيانات...</p>
          ) : alerts.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 className="size-5" /> لا توجد عمليات متأخرة أو قريبة من الاستحقاق وفق البيانات المتاحة.</div>
          ) : (
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b text-right text-muted-foreground"><th className="p-3">رقم العملية</th><th className="p-3">الموضوع</th><th className="p-3">الفرع</th><th className="p-3">تاريخ الاستحقاق</th><th className="p-3">الحالة</th><th className="p-3">المتبقي / التأخير</th></tr></thead>
              <tbody>{alerts.map(alert => <tr key={alert.id} className="border-b last:border-0"><td className="p-3 font-semibold">{alert.referenceNo}</td><td className="p-3">{alert.title}</td><td className="p-3">{alert.branch || "—"}</td><td className="p-3">{alert.due.toLocaleDateString("ar-YE")}</td><td className="p-3">{statusLabels[alert.status] ?? alert.status}</td><td className={`p-3 font-bold ${alert.remaining < 0 ? "text-red-700" : "text-amber-700"}`}>{alert.remaining < 0 ? `متأخرة ${Math.abs(alert.remaining)} يوم` : `باقي ${alert.remaining} يوم`}</td></tr>)}</tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <p className="text-xs leading-6 text-muted-foreground">تنبيه تنفيذي: تعتمد هذه الصفحة الآن على العمليات المحفوظة في قاعدة البيانات وبصلاحية الفرع. ما زالت مهلة 14 يوماً قاعدة ثابتة في الواجهة، ويلزم ربطها بإعدادات المواعيد والتصعيد المعتمدة قبل التشغيل الرسمي.</p>
    </div>
  )
}