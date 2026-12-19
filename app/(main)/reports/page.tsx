"use client"

import React, { useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export default function ReportsAndSyncPage() {
  const [loading, setLoading] = useState<string | null>(null)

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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
      </div>
    </div>
  )
}
