"use client"

import React, { useEffect, useState } from "react"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth-context"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

type Summary = {
  operations: number
  operationsByStatus: Array<{ status: string; count: number }>
  awareness: number
  awarenessByType: Array<{ type: string; count: number }>
  boxes: number
  openingMinutes: number
  monitoringVisits: number
  inventoryItems: number
  inventoryRequests: number
  externalSubmissions: number
  externalByStatus: Array<{ status: string; count: number }>
}

export default function ReportsAndSyncPage() {
  const { isAdmin } = useAuth()
  const [loading, setLoading] = useState<string | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState("")

  async function loadSummary(signal?: AbortSignal) {
    setStatsLoading(true)
    setStatsError("")
    try {
      const response = await fetch("/api/reports", { cache: "no-store", credentials: "same-origin", signal })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "تعذر تحميل الإحصائيات.")
      setSummary(data.summary as Summary)
    } catch (error) {
      if (signal?.aborted) return
      setStatsError(error instanceof Error ? error.message : "تعذر تحميل الإحصائيات.")
      setSummary(null)
    } finally {
      if (!signal?.aborted) setStatsLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void loadSummary(controller.signal)
    return () => controller.abort()
  }, [])

  const handleExportExcel = (type: string) => {
    setLoading(type)
    window.location.href = `/api/export-excel?type=${encodeURIComponent(type)}`
    window.setTimeout(() => setLoading(null), 1500)
  }

  const handleExportDoc = (format: "word" | "pdf") => {
    setLoading(format)
    toast.info(`جارٍ تجهيز التقرير بصيغة ${format.toUpperCase()}...`)
    window.location.href = `/api/export-report?format=${format}`
    window.setTimeout(() => setLoading(null), 1500)
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6 dir-rtl text-right font-sans">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-l-4 border-l-blue-900">
        <h1 className="text-xl font-black text-slate-900">الإحصائيات والتقارير</h1>
        <p className="text-xs text-slate-500 mt-1">استخراج تقارير العمليات والتوعية الميدانية وصناديق الشكاوى ومحاضر الفتح.</p>
        <p className="mt-3 rounded-lg border bg-slate-50 p-3 text-xs text-slate-700">
          تحديث قواعد البيانات المرجعية (المشاريع والمواقع والتصنيفات) متاح من صفحة «إعدادات النظام والبيانات المرجعية» فقط، بعد فحص الملف ومراجعة نتائج الاستيراد.
        </p>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900">المؤشرات التشغيلية الحالية</h2>
            <p className="text-[11px] text-slate-500">الأعداد تُجلب مباشرة من PostgreSQL وتُقيّد بنطاق صلاحية الحساب.</p>
          </div>
          <Button type="button" variant="outline" size="sm" disabled={statsLoading} onClick={() => void loadSummary()}>
            {statsLoading ? "جارٍ التحديث..." : "تحديث المؤشرات"}
          </Button>
        </div>
        {statsError && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{statsError}</div>}
        {statsLoading && !summary ? (
          <div className="rounded-xl border bg-white p-6 text-center text-xs text-slate-500">جارٍ تحميل المؤشرات من قاعدة البيانات...</div>
        ) : summary ? (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              {[
                ["العمليات والشكاوى", summary.operations],
                ["تقارير التوعية", summary.awareness],
                ["صناديق الشكاوى", summary.boxes],
                ["محاضر فتح الصناديق", summary.openingMinutes],
                ["زيارات المتابعة والتقييم", summary.monitoringVisits],
                ["أصناف المخزون", summary.inventoryItems],
                ["طلبات المخزون", summary.inventoryRequests],
                ["الاستقبالات المركزية", summary.externalSubmissions],
              ].map(([label, value]) => (
                <Card key={String(label)} className="border bg-white shadow-sm">
                  <CardContent className="p-4">
                    <p className="text-[11px] text-slate-500">{label}</p>
                    <p className="mt-2 text-2xl font-black tabular-nums text-slate-900">{Number(value).toLocaleString("ar-YE")}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              <Card className="border bg-white shadow-sm">
                <CardHeader className="border-b bg-slate-50 py-3"><CardTitle className="text-xs">العمليات حسب الحالة</CardTitle></CardHeader>
                <CardContent className="space-y-2 p-4">
                  {summary.operationsByStatus.length ? summary.operationsByStatus.map(item => (
                    <div key={item.status} className="flex justify-between gap-3 text-xs"><span>{item.status}</span><strong className="tabular-nums">{item.count.toLocaleString("ar-YE")}</strong></div>
                  )) : <p className="text-xs text-slate-500">لا توجد عمليات مسجلة.</p>}
                </CardContent>
              </Card>
              <Card className="border bg-white shadow-sm">
                <CardHeader className="border-b bg-slate-50 py-3"><CardTitle className="text-xs">تقارير التوعية حسب النوع</CardTitle></CardHeader>
                <CardContent className="space-y-2 p-4">
                  {summary.awarenessByType.length ? summary.awarenessByType.map(item => (
                    <div key={item.type} className="flex justify-between gap-3 text-xs"><span>{item.type}</span><strong className="tabular-nums">{item.count.toLocaleString("ar-YE")}</strong></div>
                  )) : <p className="text-xs text-slate-500">لا توجد تقارير توعية مسجلة.</p>}
                </CardContent>
              </Card>
              <Card className="border bg-white shadow-sm">
                <CardHeader className="border-b bg-slate-50 py-3"><CardTitle className="text-xs">الاستقبال المركزي حسب الحالة</CardTitle></CardHeader>
                <CardContent className="space-y-2 p-4">
                  {summary.externalByStatus.length ? summary.externalByStatus.map(item => (
                    <div key={item.status} className="flex justify-between gap-3 text-xs"><span>{item.status}</span><strong className="tabular-nums">{item.count.toLocaleString("ar-YE")}</strong></div>
                  )) : <p className="text-xs text-slate-500">لا توجد استقبالات مسجلة.</p>}
                </CardContent>
              </Card>
            </div>
          </>
        ) : null}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {isAdmin ? (
        <>
        <Card className="border bg-white shadow-sm">
          <CardHeader className="bg-slate-50 border-b py-3">
            <CardTitle className="text-sm font-bold text-slate-900">تنزيل مخرجات Excel</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3 text-xs">
            <Button onClick={() => handleExportExcel("operations")} disabled={loading !== null} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
              {loading === "operations" ? "جارٍ تجهيز الملف..." : "تنزيل سجل العمليات"}
            </Button>
            <Button onClick={() => handleExportExcel("awareness")} disabled={loading !== null} className="w-full bg-blue-800 hover:bg-blue-900 text-white font-bold">
              {loading === "awareness" ? "جارٍ تجهيز الملف..." : "تنزيل بيانات التوعية الميدانية"}
            </Button>
            <Button onClick={() => handleExportExcel("boxes")} disabled={loading !== null} className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold">
              {loading === "boxes" ? "جارٍ تجهيز الملف..." : "تنزيل صناديق الشكاوى ومحاضر الفتح"}
            </Button>
          </CardContent>
        </Card>

        <Card className="border bg-white shadow-sm">
          <CardHeader className="bg-slate-50 border-b py-3">
            <CardTitle className="text-sm font-bold text-slate-900">التقارير الشهرية والربعية</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3 text-xs">
            <p className="text-slate-500">تصدير تقرير الإنجاز بالهوية المعتمدة، مع إتاحة Word وPDF بحسب إمكانات التصدير المعتمدة.</p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <Button onClick={() => handleExportDoc("word")} disabled={loading !== null} className="bg-blue-700 hover:bg-blue-800 text-white font-bold">
                {loading === "word" ? "جارٍ التجهيز..." : "تصدير Word"}
              </Button>
              <Button onClick={() => handleExportDoc("pdf")} disabled={loading !== null} className="bg-red-700 hover:bg-red-800 text-white font-bold">
                {loading === "pdf" ? "جارٍ التجهيز..." : "معاينة الطباعة / حفظ PDF"}
              </Button>
            </div>
          </CardContent>
        </Card>
        </>
        ) : (
          <Card className="border bg-slate-50 shadow-sm">
            <CardContent className="p-4 text-xs text-slate-600">تنزيل الملفات التفصيلية متاح لمدير النظام فقط. تظهر لك هنا المؤشرات المسموح بها وفق نطاق حسابك.</CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
