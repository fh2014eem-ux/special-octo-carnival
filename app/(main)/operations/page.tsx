"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import type { Complaint, ComplaintStatus } from "@/lib/types"
import { categoryLabels, channelLabels, statusLabels } from "@/lib/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import * as XLSX from "xlsx"

const STATUS_FILTERS: Array<{ value: "الكل" | ComplaintStatus; label: string }> = [
  { value: "الكل", label: "جميع الحالات" },
  { value: "RECEIVED", label: statusLabels.RECEIVED },
  { value: "NEW", label: statusLabels.NEW },
  { value: "IN_PROGRESS", label: statusLabels.IN_PROGRESS },
  { value: "RESOLVED", label: statusLabels.RESOLVED },
  { value: "CLOSED", label: statusLabels.CLOSED },
  { value: "REJECTED", label: statusLabels.REJECTED },
]

export default function OperationsPage() {
  const [complaints, setComplaints] = useState<Complaint[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<"الكل" | ComplaintStatus>("الكل")
  const [typeFilter, setTypeFilter] = useState("الكل")
  const [channelFilter, setChannelFilter] = useState("الكل")
  const [reviewFilter, setReviewFilter] = useState("الكل")
  const [projectFilter, setProjectFilter] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [quickFilter, setQuickFilter] = useState("")
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [currentUser, setCurrentUser] = useState<{ id: string; name: string; role: string; branch: string } | null>(null)

  const loadComplaints = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setLoadError("")
    try {
      const response = await fetch("/api/complaints", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
        signal,
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(typeof payload.error === "string" ? payload.error : "تعذر تحميل سجل العمليات.")
      }
      setComplaints(Array.isArray(payload.complaints) ? payload.complaints : [])
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return
      const message = error instanceof Error ? error.message : "حدث خطأ غير متوقع أثناء تحميل العمليات."
      setLoadError(message)
      setComplaints([])
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadComplaints(controller.signal)
    fetch("/api/session", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then(async response => response.ok ? response.json() : null)
      .then(payload => { if (payload?.user) setCurrentUser(payload.user) })
      .catch(() => undefined)
    return () => controller.abort()
  }, [loadComplaints])

  const filteredComplaints = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase()
    return complaints.filter((item) => {
      const matchesSearch = !query || [
        item.referenceNo,
        item.citizenName,
        item.citizenPhone,
        item.title,
        item.location,
        item.description,
        item.projectNumber,
        item.projectName,
        item.parentOperationNumber,
      ].some((value) => String(value ?? "").toLocaleLowerCase().includes(query))
      const matchesStatus = statusFilter === "الكل" || item.status === statusFilter
      const matchesType = typeFilter === "الكل" || (item.type || item.category) === typeFilter
      const matchesChannel = channelFilter === "الكل" || item.channel === channelFilter
      const matchesReview = reviewFilter === "الكل" || item.workflowStatus === reviewFilter
      const matchesProject = !projectFilter.trim() || [item.projectNumber, item.projectName].some(value => String(value || "").toLocaleLowerCase().includes(projectFilter.trim().toLocaleLowerCase()))
      const createdDate = item.createdAt ? new Date(item.createdAt).toISOString().slice(0, 10) : ""
      const matchesDateFrom = !dateFrom || createdDate >= dateFrom
      const matchesDateTo = !dateTo || createdDate <= dateTo
      const matchesQuick = !quickFilter
        || (quickFilter === "non-closed" && item.status !== "CLOSED")
        || (quickFilter === "in-progress" && item.status === "IN_PROGRESS")
        || (quickFilter === "message-recorded" && Boolean(item.responseMessage))
        || (quickFilter.startsWith("funder:") && item.projectFunder === quickFilter.slice(7))
        || (quickFilter.startsWith("sector:") && item.projectSector === quickFilter.slice(7))
        || (quickFilter.startsWith("creator:") && item.createdByName === quickFilter.slice(8))
      return matchesSearch && matchesStatus && matchesType && matchesChannel && matchesReview && matchesProject && matchesDateFrom && matchesDateTo && matchesQuick
    })
  }, [complaints, searchTerm, statusFilter, typeFilter, channelFilter, reviewFilter, projectFilter, dateFrom, dateTo, quickFilter])

  const handleWorkflowAction = async (item: Complaint, action: "approve" | "return_to_entry" | "return_to_branch") => {
    const labels = {
      approve: "اعتماد العملية",
      return_to_entry: "إعادة العملية إلى مدخل البيانات للتصحيح",
      return_to_branch: "إعادة العملية إلى الفرع",
    }
    const note = action === "approve" ? "" : window.prompt(`يرجى إدخال سبب ${labels[action]}:`)?.trim() || ""
    if (action !== "approve" && note.length < 3) {
      toast.error("يجب إدخال سبب واضح للإعادة.")
      return
    }
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(item.id)}/workflow`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || "تعذر تنفيذ إجراء المراجعة.")
      toast.success(`تم ${labels[action]} بنجاح.`)
      await loadComplaints()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تنفيذ إجراء المراجعة.")
    }
  }

  const handleExportFilteredExcel = () => {
    if (filteredComplaints.length === 0) {
      toast.error("لا توجد سجلات فعلية مطابقة للتصدير.")
      return
    }
    const headers = ["رقم العملية", "نوع العملية", "نوع الإدخال", "رقم الدفعة", "طبيعة العملية", "رقم العملية الرئيس", "رقم المشروع", "اسم المشروع", "الممول", "القطاع", "مدخل البيانات", "الحالة", "حالة مراجعة الفرع", "مقدم الطلب", "الهاتف", "الموقع", "الموضوع", "القناة", "الفرع", "تاريخ التسجيل"]
    const rows = filteredComplaints.map((item) => [
      item.referenceNo,
      categoryLabels[item.type || item.category] ?? item.type ?? item.category,
      item.entryType || "فردي",
      item.batchId || "",
      item.operationNature || "جديدة",
      item.parentOperationNumber || "",
      item.projectNumber || "",
      item.projectName || "",
      item.projectFunder || "",
      item.projectSector || "",
      item.createdByName || "",
      statusLabels[item.status] ?? item.status,
      ({ PENDING_BRANCH_REVIEW: "بانتظار مراجعة الفرع", APPROVED: "معتمدة", RETURNED_TO_ENTRY: "معادة للتصحيح", RETURNED_TO_BRANCH: "معادة للفرع" } as Record<string, string>)[item.workflowStatus || "APPROVED"] || "",
      item.citizenName ?? "",
      item.citizenPhone ?? "",
      item.location ?? "",
      item.title,
      channelLabels[item.channel ?? ""] ?? item.channel ?? "",
      item.branch || "",
      item.createdAt ? new Date(item.createdAt).toLocaleString("ar") : "",
    ])
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows])
    worksheet["!cols"] = headers.map((header) => ({ wch: Math.max(14, Math.min(30, header.length + 5)) }))
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "سجل العمليات")
    XLSX.writeFile(workbook, `سجل_العمليات_${new Date().toISOString().slice(0, 10)}.xlsx`)
    toast.success(`تم تصدير ${filteredComplaints.length} سجل فعلي إلى Excel.`)
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6 dir-rtl text-right font-sans">
      <div className="bg-white p-6 rounded-2xl shadow-sm border flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900">سجل العمليات والشكاوى</h1>
          <p className="text-xs text-slate-500 mt-1">السجلات المحفوظة في قاعدة البيانات والمرئية ضمن صلاحية حسابك</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/operations/bulk"><Button className="bg-indigo-700 text-white font-bold text-xs">إدخال جماعي</Button></Link>
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-lg border px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">الوصول السريع ▾</summary>
            <div className="absolute left-0 z-20 mt-2 max-h-80 w-64 overflow-y-auto rounded-xl border bg-white p-2 shadow-xl">
              <p className="px-2 py-1 text-[11px] font-bold text-slate-500">حالات العمليات والرسائل</p>
              {[
                ["", "إلغاء التصفية السريعة"],
                ["message-recorded", "عمليات لديها نص رد مسجل"],
                ["non-closed", "العمليات غير المغلقة"],
                ["in-progress", "العمليات قيد المعالجة"],
              ].map(([value, label]) => <button key={value} type="button" onClick={() => setQuickFilter(value)} className={`block w-full rounded-lg px-2 py-2 text-right text-xs hover:bg-blue-50 ${quickFilter === value ? "bg-blue-50 font-bold text-blue-900" : ""}`}>{label}</button>)}
              <p className="mt-2 border-t px-2 py-1 text-[11px] font-bold text-slate-500">حسب الممول</p>
              {[...new Set(complaints.map(item => item.projectFunder).filter((value): value is string => Boolean(value)))].sort().map(value => <button key={value} type="button" onClick={() => setQuickFilter("funder:" + value)} className="block w-full rounded-lg px-2 py-2 text-right text-xs hover:bg-blue-50">{value}</button>)}
              <p className="mt-2 border-t px-2 py-1 text-[11px] font-bold text-slate-500">حسب القطاع</p>
              {[...new Set(complaints.map(item => item.projectSector).filter((value): value is string => Boolean(value)))].sort().map(value => <button key={value} type="button" onClick={() => setQuickFilter("sector:" + value)} className="block w-full rounded-lg px-2 py-2 text-right text-xs hover:bg-blue-50">{value}</button>)}
              <p className="mt-2 border-t px-2 py-1 text-[11px] font-bold text-slate-500">حسب مدخل البيانات</p>
              {[...new Set(complaints.map(item => item.createdByName).filter((value): value is string => Boolean(value)))].sort().map(value => <button key={value} type="button" onClick={() => setQuickFilter("creator:" + value)} className="block w-full rounded-lg px-2 py-2 text-right text-xs hover:bg-blue-50">{value}</button>)}
            </div>
          </details>
          <Button onClick={handleExportFilteredExcel} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs">
            تنزيل السجلات الظاهرة Excel
          </Button>
          <Button onClick={() => void loadComplaints()} variant="outline" disabled={loading}>
            تحديث القائمة
          </Button>
          <Link href="/operations/new">
            <Button className="bg-blue-900 hover:bg-blue-950 text-white font-bold text-xs">
              إدخال عملية جديدة
            </Button>
          </Link>
        </div>
      </div>

      <Card className="border shadow-sm bg-white">
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">بحث:</label>
            <Input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="رقم العملية أو الاسم أو الهاتف أو الموضوع" className="text-xs bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">تصفية حسب الحالة:</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "الكل" | ComplaintStatus)} className="w-full p-2 border rounded-lg text-xs bg-white">
              {STATUS_FILTERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">تصفية حسب نوع العملية:</label>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-full p-2 border rounded-lg text-xs bg-white">
              <option value="الكل">جميع الأنواع</option>
              <option value="شكوى">شكوى</option>
              <option value="بلاغ">بلاغ</option>
              <option value="استعلام">استعلام</option>
              <option value="طلب">طلب</option>
              <option value="مقترح">مقترح</option>
              <option value="إطراء">إطراء</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">قناة الاستقبال:</label>
            <select value={channelFilter} onChange={event => setChannelFilter(event.target.value)} className="w-full p-2 border rounded-lg text-xs bg-white">
              <option value="الكل">جميع القنوات</option>
              {[...new Set(complaints.map(item => item.channel).filter((value): value is string => Boolean(value)))].sort().map(value => <option key={value} value={value}>{channelLabels[value] || value}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">مراجعة الفرع:</label>
            <select value={reviewFilter} onChange={event => setReviewFilter(event.target.value)} className="w-full p-2 border rounded-lg text-xs bg-white">
              <option value="الكل">جميع حالات المراجعة</option>
              <option value="PENDING_BRANCH_REVIEW">بانتظار مراجعة الفرع</option>
              <option value="APPROVED">معتمدة</option>
              <option value="RETURNED_TO_ENTRY">معادة لمدخل البيانات</option>
              <option value="RETURNED_TO_BRANCH">معادة إلى الفرع</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">المشروع (رقم أو اسم):</label>
            <Input value={projectFilter} onChange={event => setProjectFilter(event.target.value)} placeholder="ابحث بالمشروع" className="text-xs bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">من تاريخ:</label>
            <Input type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} className="text-xs bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">إلى تاريخ:</label>
            <Input type="date" min={dateFrom || undefined} value={dateTo} onChange={event => setDateTo(event.target.value)} className="text-xs bg-slate-50" />
          </div>
        </CardContent>
      </Card>

      <Card className="border shadow-sm bg-white overflow-hidden">
        <CardHeader className="bg-slate-50 border-b py-3">
          <CardTitle className="text-xs font-bold text-slate-800">قائمة العمليات المسجلة ({filteredComplaints.length} سجل)</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">جارٍ تحميل السجلات من قاعدة البيانات...</p>
          ) : loadError ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-red-700">{loadError}</p>
              <Button variant="outline" onClick={() => void loadComplaints()}>إعادة المحاولة</Button>
            </div>
          ) : (
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 text-slate-700 border-b font-bold">
                <tr>
                  <th className="p-3">رقم العملية</th>
                  <th className="p-3">النوع</th>
                  <th className="p-3">طبيعة العملية</th>
                  <th className="p-3">العملية الرئيسة</th>
                  <th className="p-3">المشروع</th>
                  <th className="p-3">القناة</th>
                  <th className="p-3">مقدم الطلب</th>
                  <th className="p-3">الموضوع</th>
                  <th className="p-3">الموقع</th>
                  <th className="p-3">الحالة</th>
                  <th className="p-3">مراجعة الفرع</th>
                  <th className="p-3">تاريخ التسجيل</th>
                  <th className="p-3">التفاصيل</th>
                  <th className="p-3">إجراءات المراجعة والتعديل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredComplaints.length === 0 ? (
                  <tr><td colSpan={14} className="p-6 text-center text-slate-500">لا توجد سجلات فعلية مطابقة للبحث والتصفية.</td></tr>
                ) : filteredComplaints.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-mono font-bold text-blue-900">{item.referenceNo}</td>
                    <td className="p-3 font-bold">{categoryLabels[item.type || item.category] ?? item.type ?? item.category}</td>
                    <td className="p-3">{item.operationNature || "جديدة"}</td>
                    <td className="p-3 font-mono">{item.parentOperationNumber || "—"}</td>
                    <td className="p-3">{item.projectNumber ? item.projectNumber + " — " + (item.projectName || "") : "—"}</td>
                    <td className="p-3">{channelLabels[item.channel ?? ""] ?? item.channel ?? "—"}</td>
                    <td className="p-3 font-semibold">{item.citizenName || "—"}</td>
                    <td className="p-3 text-slate-600">{item.title}</td>
                    <td className="p-3 text-slate-600">{item.location || "—"}</td>
                    <td className="p-3"><span className="px-2 py-1 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-bold">{statusLabels[item.status] ?? item.status}</span></td>
                    <td className="p-3 text-xs">{({ PENDING_BRANCH_REVIEW: "بانتظار المراجعة", APPROVED: "معتمدة", RETURNED_TO_ENTRY: "معادة للتصحيح", RETURNED_TO_BRANCH: "معادة للفرع" } as Record<string, string>)[item.workflowStatus || "APPROVED"] || "—"}</td>
                    <td className="p-3 text-slate-600">{item.createdAt ? new Date(item.createdAt).toLocaleDateString("ar") : "—"}</td>
                    <td className="p-3"><div className="flex flex-wrap gap-1"><Link href={`/operations/${encodeURIComponent(item.id)}`}><Button size="sm" variant="outline" className="h-7 text-[10px]">فتح التفاصيل</Button></Link>{currentUser && ["مدير النظام", "مسؤول شكاوى وامتثال", "إدارة عامة"].includes(currentUser.role) && item.status !== "CLOSED" && <Link href={`/operations/new?resume=${encodeURIComponent(item.id)}`}><Button size="sm" variant="ghost" className="h-7 px-2 text-[10px]">تعديل</Button></Link>}</div></td>
                    <td className="p-3">
                      {currentUser && (currentUser.role === "مدير النظام" || currentUser.role === "مسؤول شكاوى وامتثال") && item.workflowStatus === "PENDING_BRANCH_REVIEW" ? (
                        <div className="flex flex-wrap gap-1 min-w-44">
                          <Button size="sm" className="h-7 text-[10px] bg-emerald-700" onClick={() => void handleWorkflowAction(item, "approve")}>اعتماد</Button>
                          <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => void handleWorkflowAction(item, "return_to_entry")}>إعادة للمُدخل</Button>
                        </div>
                      ) : currentUser?.role === "مدير النظام" && item.workflowStatus === "APPROVED" ? (
                        <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => void handleWorkflowAction(item, "return_to_branch")}>إعادة للفرع</Button>
                      ) : currentUser?.role === "مدخل بيانات" && item.workflowStatus === "RETURNED_TO_ENTRY" ? (
                        <Link href={`/operations/${encodeURIComponent(item.id)}/edit`}>
                          <Button size="sm" variant="outline" className="h-7 text-[10px]">تصحيح وإعادة الإرسال</Button>
                        </Link>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
