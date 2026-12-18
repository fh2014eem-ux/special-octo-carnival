"use client"

import React, { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { BellRing, Clock3, AlertTriangle, CheckCircle2 } from "lucide-react"
import type { Complaint } from "@/lib/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

const SLA_DAYS = 14

type AlertOperation = {
  id: string
  operationNo: string
  subject: string
  branch: string
  createdAt: string
  status: string
  due: Date
  remaining: number
  level: "متأخرة" | "قريبة الاستحقاق"
}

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
        if (!response.ok) {
          throw new Error(typeof payload.error === "string" ? payload.error : "تعذر تحميل بيانات التنبيهات.")
        }
        setComplaints(Array.isArray(payload.complaints) ? payload.complaints : [])
      } catch (cause) {
        if (controller.signal.aborted) return
        setComplaints([])
        setError(cause instanceof Error ? cause.message : "تعذر تحميل بيانات التنبيهات.")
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
      .filter((item) => item.status !== "CLOSED" && item.status !== "RESOLVED" && item.status !== "REJECTED")
      .map((item) => {
        const createdAt = item.createdAt
        const due = new Date(new Date(createdAt).getTime() + SLA_DAYS * 86400000)
        const remaining = Math.ceil((due.getTime() - now) / 86400000)
        return {
          id: item.id,
          operationNo: item.referenceNo,
          subject: item.title,
          branch: item.branch ?? "",
          createdAt,
          status: item.status,
          due,
          remaining,
          level: remaining < 0 ? "متأخرة" : "قريبة الاستحقاق",
        }
      })
      .filter((item) => item.remaining <= 3)
      .sort((a, b) => a.remaining - b.remaining)
  }, [complaints])

  const overdue = alerts.filter((item) => item.remaining < 0).length
  const dueSoon = alerts.length - overdue

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 text-right sm:p-6" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-black"><BellRing className="size-5" /> إدارة التنبيهات والتأخير</h1>
          <p className="mt-1 text-sm text-muted-foreground">متابعة العمليات القريبة من موعد الاستحقاق والمتجاوزة للمدة وفق السجلات المحفوظة في قاعدة البيانات.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => window.location.reload()} disabled={loading}>تحديث البيانات</Button>
          <Link href="/operations" className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-100">عرض سجل العمليات</Link>
        </div>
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
            <p className="p-6 text-center text-sm text-muted-foreground">جارٍ تحميل التنبيهات من قاعدة البيانات...</p>
          ) : error ? (
            <p className="p-6 text-center text-sm text-red-700">لم يتم تحميل التنبيهات؛ لا يمكن تأكيد خلو السجل من الحالات المتأخرة.</p>
          ) : alerts.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 className="size-5" /> لا توجد عمليات متأخرة أو قريبة من الاستحقاق ضمن البيانات المتاحة.</div>
          ) : (
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b text-right text-muted-foreground"><th className="p-3">رقم العملية</th><th className="p-3">الموضوع</th><th className="p-3">الفرع</th><th className="p-3">تاريخ الاستحقاق</th><th className="p-3">الحالة</th><th className="p-3">المتبقي / التأخير</th></tr></thead>
              <tbody>{alerts.map((item) => <tr key={item.id} className="border-b last:border-0"><td className="p-3 font-semibold">{item.operationNo}</td><td className="p-3">{item.subject}</td><td className="p-3">{item.branch || "—"}</td><td className="p-3">{item.due.toLocaleDateString("ar-YE")}</td><td className="p-3">{item.status === "IN_PROGRESS" ? "قيد المعالجة" : "جديدة"}</td><td className={`p-3 font-bold ${item.remaining < 0 ? "text-red-700" : "text-amber-700"}`}>{item.remaining < 0 ? `متأخرة ${Math.abs(item.remaining)} يوم` : `باقي ${item.remaining} يوم`}</td></tr>)}</tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <p className="text-xs leading-6 text-muted-foreground">قاعدة التنبيه الحالية: 14 يوماً من تاريخ تسجيل العملية، مع إظهار الحالات التي يتبقى لها 3 أيام أو أقل. يلزم اعتماد مدد الاستحقاق والتصعيد النهائية قبل التشغيل الرسمي.</p>
    </div>
  )
}
