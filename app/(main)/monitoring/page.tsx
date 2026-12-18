"use client"

import React, { useEffect, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import ProjectReferencePicker, { type ReferenceProjectOption } from "@/components/project-reference-picker"

export default function FieldMonitoringPage() {
  const [monitorings, setMonitorings] = useState<Array<{ id: string; project: string; date: string; location: string; officer: string; result: string }>>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")

  useEffect(() => {
    let cancelled = false
    fetch("/api/field-monitoring", { cache: "no-store", credentials: "same-origin" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر جلب تقارير المتابعة.")
        return Array.isArray(result.items) ? result.items : []
      })
      .then(items => {
        if (!cancelled) setMonitorings(items.map((item: any) => ({
          id: String(item.id), project: `${item.projectName} (${item.projectNumber})`,
          date: String(item.visitStartDate || "").slice(0, 10), location: String(item.location || ""),
          officer: String(item.team || ""), result: String(item.result || ""),
        })))
      })
      .catch(error => { if (!cancelled) setLoadError(error instanceof Error ? error.message : "تعذر جلب التقارير.") })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const [projectNo, setProjectNo] = useState("")
  const [selectedProject, setSelectedProject] = useState<ReferenceProjectOption | null>(null)
  const [saving, setSaving] = useState(false)
  const [date, setDate] = useState("")
  const [dateEnd, setDateEnd] = useState("")
  const [goal, setGoal] = useState("")
  const [location, setLocation] = useState("")
  const [officer, setOfficer] = useState("")
  const [result, setResult] = useState("")

  const handleAdd = async () => {
    if (saving) return
    if (!selectedProject || selectedProject.id !== projectNo.trim() || !result.trim() || !officer.trim() || !date || !dateEnd || !goal.trim()) {
      toast.error("اختر مشروعاً معتمداً، وأدخل فترة الزيارة وهدفها واسم الفريق ونتائج المتابعة.")
      return
    }
    setSaving(true)
    setSaving(true)
    try {
      const response = await fetch("/api/field-monitoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ projectNumber: selectedProject.id, visitStartDate: date, visitEndDate: dateEnd, location, team: officer, goal, result }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "تعذر حفظ تقرير المتابعة.")
      const item = payload.item
      setMonitorings(prev => [{
        id: String(item.id), project: `${item.projectName} (${item.projectNumber})`,
        date: String(item.visitStartDate || "").slice(0, 10), location: String(item.location || ""),
        officer: String(item.team || ""), result: String(item.result || ""),
      }, ...prev])
      setProjectNo("")
      setSelectedProject(null)
      setDate("")
      setDateEnd("")
      setGoal("")
      setLocation("")
      setOfficer("")
      setResult("")
      toast.success("تم حفظ تقرير المتابعة في قاعدة البيانات المركزية.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ التقرير. لم يتم تأكيد العملية.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6 dir-rtl text-right font-sans">
      <div className="bg-white p-4 rounded-xl shadow-sm border flex justify-between items-center">
        <div>
          <h1 className="text-lg font-bold text-gray-900">📍 المحور السادس: المتابعة الميدانية والرقابة</h1>
          <p className="text-xs text-gray-500 mt-0.5">توثيق زيارات ومتابعات المشاريع الميدانية، تسجيل الملاحظات، النتائج والتقارير المرتبطة.</p>
        </div>
      </div>

      <Card>
        <CardHeader className="bg-gray-50 py-3 border-b">
          <CardTitle className="text-sm font-bold">تسجيل تقرير متابعة ميدانية جديد</CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <ProjectReferencePicker
                value={projectNo}
                selectedName={selectedProject?.name || ""}
                onChange={value => { setProjectNo(value); setSelectedProject(null) }}
                onSelect={project => { setSelectedProject(project); setProjectNo(project.id) }}
                label="المشروع المعتمد *"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">تاريخ بداية الزيارة *</label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="block font-semibold mb-1">تاريخ نهاية الزيارة *</label>
              <Input type="date" min={date || undefined} value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} />
            </div>
            <div>
              <label className="block font-semibold mb-1">الموقع / العزلة</label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="الموقع" />
            </div>
            <div>
              <label className="block font-semibold mb-1">المنفذ / الضابط</label>
              <Input value={officer} onChange={(e) => setOfficer(e.target.value)} placeholder="اسم المختص" />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">هدف الزيارة *</label>
            <Textarea rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="حدد هدف الزيارة الميدانية..." />
          </div>
          <div>
            <label className="block font-semibold mb-1">نتائج المتابعة والملاحظات والتقرير *</label>
            <Textarea rows={3} value={result} onChange={(e) => setResult(e.target.value)} placeholder="اكتب نتائج المتابعة الميدانية والملاحظات الإدارية والفنية..." />
          </div>
          <div className="flex justify-end pt-2">
            <Button onClick={handleAdd} disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ وإرسال التقرير الميداني"}</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="bg-gray-50 py-3 border-b">
          <CardTitle className="text-sm font-bold">سجل تقارير المتابعة الميدانية المسجلة في قاعدة البيانات</CardTitle>
        </CardHeader>
        <CardContent className="p-4 overflow-x-auto text-xs">
          <table className="w-full border-collapse border bg-white">
            <thead>
              <tr className="bg-gray-100 border-b">
                <th className="p-2 border">#</th>
                <th className="p-2 border">المشروع</th>
                <th className="p-2 border">التاريخ</th>
                <th className="p-2 border">الموقع</th>
                <th className="p-2 border">المنفذ</th>
                <th className="p-2 border">النتائج والملاحظات</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="p-4 text-center text-slate-500">جارٍ تحميل التقارير...</td></tr>}
              {loadError && <tr><td colSpan={6} className="p-4 text-center text-red-700">{loadError}</td></tr>}
              {!loading && !loadError && monitorings.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-slate-500">لا توجد تقارير متابعة مسجلة لهذا النطاق.</td></tr>}
              {monitorings.map((m, idx) => (
                <tr key={m.id} className="border-b">
                  <td className="p-2 border text-center">{idx + 1}</td>
                  <td className="p-2 border font-bold text-blue-700">{m.project}</td>
                  <td className="p-2 border">{m.date}</td>
                  <td className="p-2 border">{m.location}</td>
                  <td className="p-2 border">{m.officer}</td>
                  <td className="p-2 border">{m.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}