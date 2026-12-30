"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import ProjectReferencePicker, { type ReferenceProjectOption } from "@/components/project-reference-picker"

type Department = "OPERATIONS" | "FIELD_ADMINISTRATION" | "COMPLAINT_BOXES"
type CorrectiveAction = {
  id: string
  department: Department
  actionType: string
  actionDate: string
  executor: string
  description: string
  analysis: string | null
  recommendation: string | null
  proposal: string | null
  projectNumber: string | null
  projectName: string | null
  branch: string
  status: string
}
type Stats = { total: number; grouped: Array<{ department: string; status: string; _count: { _all: number } }> }

const DEPARTMENTS: Array<{ value: Department; label: string; description: string }> = [
  { value: "OPERATIONS", label: "العمليات", description: "معالجة ملاحظات العمليات والتوصيات والتحليل والمقترحات." },
  { value: "FIELD_ADMINISTRATION", label: "الإدارة الميدانية والتوعية", description: "إجراءات تصحيحية مرتبطة بالتوعية الميدانية وأنشطتها." },
  { value: "COMPLAINT_BOXES", label: "صناديق الشكاوى ومحاضر الفتح", description: "معالجة ملاحظات الصناديق ومحاضر الفتح والإجراءات المرتبطة بها." },
]
const STATUS_LABELS: Record<string, string> = { OPEN: "مفتوح", IN_PROGRESS: "قيد التنفيذ", COMPLETED: "مكتمل", CANCELLED: "ملغي" }
const DEPARTMENT_LABELS: Record<string, string> = Object.fromEntries(DEPARTMENTS.map(item => [item.value, item.label]))

export default function CorrectiveActionsPage() {
  const [items, setItems] = useState<CorrectiveAction[]>([])
  const [stats, setStats] = useState<Stats>({ total: 0, grouped: [] })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)

  const [departmentFilter, setDepartmentFilter] = useState<"ALL" | Department>("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")

  const [department, setDepartment] = useState<Department>("OPERATIONS")
  const [actionType, setActionType] = useState("")
  const [actionDate, setActionDate] = useState("")
  const [executor, setExecutor] = useState("")
  const [description, setDescription] = useState("")
  const [analysis, setAnalysis] = useState("")
  const [recommendation, setRecommendation] = useState("")
  const [proposal, setProposal] = useState("")
  const [projectQuery, setProjectQuery] = useState("")
  const [selectedProject, setSelectedProject] = useState<ReferenceProjectOption | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError("")
    try {
      const response = await fetch("/api/corrective-actions", { cache: "no-store", credentials: "same-origin" })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "تعذر تحميل الإجراءات التصحيحية.")
      setItems(Array.isArray(payload.items) ? payload.items : [])
      setStats(payload.stats && typeof payload.stats.total === "number" ? payload.stats : { total: 0, grouped: [] })
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "تعذر تحميل سجل الإجراءات التصحيحية.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return items.filter(item => {
      const matchesDepartment = departmentFilter === "ALL" || item.department === departmentFilter
      const matchesStatus = statusFilter === "ALL" || item.status === statusFilter
      const searchable = [item.actionType, item.description, item.executor, item.projectNumber, item.projectName, item.analysis, item.recommendation, item.proposal].join(" ").toLocaleLowerCase()
      const date = String(item.actionDate).slice(0, 10)
      return matchesDepartment && matchesStatus && (!query || searchable.includes(query)) && (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo)
    })
  }, [items, departmentFilter, statusFilter, search, dateFrom, dateTo])

  const countFor = (value: string) => stats.grouped.filter(item => item.department === value).reduce((sum, item) => sum + item._count._all, 0)
  const openCount = stats.grouped.filter(item => item.status === "OPEN" || item.status === "IN_PROGRESS").reduce((sum, item) => sum + item._count._all, 0)

  const resetForm = () => {
    setActionType("")
    setActionDate("")
    setExecutor("")
    setDescription("")
    setAnalysis("")
    setRecommendation("")
    setProposal("")
    setProjectQuery("")
    setSelectedProject(null)
  }

  const save = async () => {
    if (saving) return
    if (!actionType.trim() || !actionDate || !executor.trim() || description.trim().length < 5) {
      toast.error("أكمل القسم ونوع الإجراء والتاريخ والمنفذ والوصف قبل الحفظ.")
      return
    }
    setSaving(true)
    try {
      const response = await fetch("/api/corrective-actions", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          department, actionType, actionDate, executor, description, analysis, recommendation, proposal,
          projectNumber: selectedProject?.id || "",
        }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "تعذر حفظ الإجراء التصحيحي.")
      toast.success("تم تسجيل الإجراء التصحيحي في قاعدة البيانات المركزية.")
      resetForm()
      setShowForm(false)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ الإجراء التصحيحي.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 text-right sm:p-6" dir="rtl">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border border-r-4 border-r-primary bg-card p-5 shadow-sm">
        <div>
          <h1 className="text-xl font-bold">التحليل والإجراءات التصحيحية</h1>
          <p className="mt-1 text-sm text-muted-foreground">سجل موحد للإجراءات التصحيحية موزع على العمليات والإدارة الميدانية وصناديق الشكاوى ومحاضر الفتح.</p>
        </div>
        <Button onClick={() => setShowForm(value => !value)}>{showForm ? "إغلاق نموذج التسجيل" : "تسجيل إجراء تصحيحي جديد"}</Button>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">إجمالي الإجراءات المسجلة</p><p className="mt-2 text-2xl font-bold tabular-nums">{stats.total}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">العمليات</p><p className="mt-2 text-2xl font-bold tabular-nums">{countFor("OPERATIONS")}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">الإدارة الميدانية</p><p className="mt-2 text-2xl font-bold tabular-nums">{countFor("FIELD_ADMINISTRATION")}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">صناديق الشكاوى</p><p className="mt-2 text-2xl font-bold tabular-nums">{countFor("COMPLAINT_BOXES")}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">مفتوح / قيد التنفيذ</p><p className="mt-2 text-2xl font-bold tabular-nums">{openCount}</p></CardContent></Card>
      </section>

      <section className="grid gap-3 lg:grid-cols-3">
        {DEPARTMENTS.map(item => (
          <button key={item.value} type="button" onClick={() => setDepartmentFilter(current => current === item.value ? "ALL" : item.value)} className={`rounded-xl border p-4 text-right transition-colors ${departmentFilter === item.value ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-card hover:bg-muted/40"}`}>
            <span className="font-semibold">{item.label}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{item.description}</span>
            <span className="mt-3 block text-lg font-bold tabular-nums">{countFor(item.value)} إجراء</span>
          </button>
        ))}
      </section>

      {showForm && (
        <Card>
          <CardHeader className="border-b bg-muted/30"><CardTitle className="text-base">تسجيل إجراء تصحيحي</CardTitle></CardHeader>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="mb-1 block text-sm font-semibold">الإدارة / القسم المعني *</label><select value={department} onChange={event => setDepartment(event.target.value as Department)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">{DEPARTMENTS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
              <div><label className="mb-1 block text-sm font-semibold">نوع الإجراء التصحيحي *</label><Input value={actionType} onChange={event => setActionType(event.target.value)} placeholder="مثال: معالجة ملاحظة أو تنفيذ توصية" /></div>
              <div><label className="mb-1 block text-sm font-semibold">تاريخ التنفيذ *</label><Input type="date" value={actionDate} onChange={event => setActionDate(event.target.value)} /></div>
              <div><label className="mb-1 block text-sm font-semibold">المنفذ / الجهة المسؤولة *</label><Input value={executor} onChange={event => setExecutor(event.target.value)} placeholder="اسم الموظف أو الفريق أو الجهة" /></div>
            </div>
            <div>
              <ProjectReferencePicker value={projectQuery} selectedName={selectedProject?.name || ""} onChange={value => { setProjectQuery(value); setSelectedProject(null) }} onSelect={project => { setSelectedProject(project); setProjectQuery(project.id) }} label="المشروع المرتبط (اختياري)" />
              {selectedProject && <div className="mt-2 flex items-center justify-between rounded-md bg-muted/30 p-2 text-sm"><span>{selectedProject.id} — {selectedProject.name}</span><Button type="button" size="sm" variant="ghost" onClick={() => { setSelectedProject(null); setProjectQuery("") }}>إزالة المشروع</Button></div>}
            </div>
            <div><label className="mb-1 block text-sm font-semibold">وصف الإجراء والمعالجة المنفذة *</label><Textarea rows={3} value={description} onChange={event => setDescription(event.target.value)} placeholder="وضح الملاحظة والإجراء الذي تم تنفيذه..." /></div>
            <div className="grid gap-3 lg:grid-cols-3">
              <div><label className="mb-1 block text-sm font-semibold">التحليل</label><Textarea rows={3} value={analysis} onChange={event => setAnalysis(event.target.value)} placeholder="تحليل السبب والجذور..." /></div>
              <div><label className="mb-1 block text-sm font-semibold">التوصيات</label><Textarea rows={3} value={recommendation} onChange={event => setRecommendation(event.target.value)} placeholder="التوصيات والإجراءات المطلوبة..." /></div>
              <div><label className="mb-1 block text-sm font-semibold">المقترحات</label><Textarea rows={3} value={proposal} onChange={event => setProposal(event.target.value)} placeholder="المقترحات للتحسين ومنع التكرار..." /></div>
            </div>
            <div className="flex justify-end gap-2 border-t pt-4"><Button variant="outline" onClick={() => { resetForm(); setShowForm(false) }}>إلغاء</Button><Button onClick={save} disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ الإجراء التصحيحي"}</Button></div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="border-b bg-muted/30"><CardTitle className="text-base">الإحصائيات والتقارير وسجل الإجراءات</CardTitle></CardHeader>
        <CardContent className="space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="xl:col-span-2"><label className="mb-1 block text-xs font-semibold">بحث وفرز</label><Input value={search} onChange={event => setSearch(event.target.value)} placeholder="ابحث بالنوع أو الوصف أو المشروع أو المنفذ..." /></div>
            <div><label className="mb-1 block text-xs font-semibold">القسم</label><select value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value as "ALL" | Department)} className="h-10 w-full rounded-md border bg-background px-2 text-sm"><option value="ALL">كل الإدارات</option>{DEPARTMENTS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
            <div><label className="mb-1 block text-xs font-semibold">الحالة</label><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="h-10 w-full rounded-md border bg-background px-2 text-sm"><option value="ALL">كل الحالات</option><option value="OPEN">مفتوح</option><option value="IN_PROGRESS">قيد التنفيذ</option><option value="COMPLETED">مكتمل</option><option value="CANCELLED">ملغي</option></select></div>
            <div className="flex items-end"><Button variant="outline" className="w-full" onClick={() => { setSearch(""); setDepartmentFilter("ALL"); setStatusFilter("ALL"); setDateFrom(""); setDateTo("") }}>مسح التصفية</Button></div>
            <div><label className="mb-1 block text-xs font-semibold">من تاريخ</label><Input type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} /></div>
            <div><label className="mb-1 block text-xs font-semibold">إلى تاريخ</label><Input type="date" value={dateTo} onChange={event => setDateTo(event.target.value)} /></div>
            <div className="flex items-end text-sm text-muted-foreground">عدد النتائج: <b className="mr-1 text-foreground">{filteredItems.length}</b></div>
          </div>

          {loading && <p className="p-5 text-center text-sm text-muted-foreground">جارٍ تحميل السجل والإحصائيات...</p>}
          {loadError && <p className="p-5 text-center text-sm text-destructive">{loadError}</p>}
          {!loading && !loadError && filteredItems.length === 0 && <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">لا توجد إجراءات تصحيحية مسجلة تطابق خيارات البحث والتصفية.</p>}
          {!loading && !loadError && filteredItems.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-muted/40"><tr className="border-b"><th className="p-3 text-right">الإدارة</th><th className="p-3 text-right">نوع الإجراء</th><th className="p-3 text-right">المشروع</th><th className="p-3 text-right">التاريخ</th><th className="p-3 text-right">المنفذ</th><th className="p-3 text-right">الوصف</th><th className="p-3 text-right">الحالة</th></tr></thead>
                <tbody>{filteredItems.map(item => (
                  <tr key={item.id} className="border-b align-top hover:bg-muted/20">
                    <td className="p-3">{DEPARTMENT_LABELS[item.department] || item.department}</td>
                    <td className="p-3 font-semibold">{item.actionType}</td>
                    <td className="p-3">{item.projectNumber ? <>{item.projectNumber}<span className="block text-xs text-muted-foreground">{item.projectName}</span></> : "—"}</td>
                    <td className="p-3 whitespace-nowrap">{String(item.actionDate).slice(0, 10)}</td>
                    <td className="p-3">{item.executor}</td>
                    <td className="max-w-sm whitespace-pre-wrap p-3">{item.description}</td>
                    <td className="p-3">{STATUS_LABELS[item.status] || item.status}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
