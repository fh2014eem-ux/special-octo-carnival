"use client"

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import ProjectReferencePicker, { type ReferenceProjectOption } from "@/components/project-reference-picker"

type MonitoringRecord = {
  id: string
  projectNumbers: string[]
  projectNames: string[]
  date: string
  location: string
  officer: string
  result: string
  attachments: Array<{ id: string; fileName: string }>
}

type LocationLevel = "directorates" | "subDistricts" | "villages"

export default function FieldMonitoringPage() {
  const [monitorings, setMonitorings] = useState<MonitoringRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [saving, setSaving] = useState(false)

  const [projectMode, setProjectMode] = useState<"SINGLE" | "MULTIPLE">("SINGLE")
  const [projectQuery, setProjectQuery] = useState("")
  const [selectedProjects, setSelectedProjects] = useState<ReferenceProjectOption[]>([])

  const [governorates, setGovernorates] = useState<string[]>([])
  const [directorates, setDirectorates] = useState<string[]>([])
  const [subDistricts, setSubDistricts] = useState<string[]>([])
  const [villages, setVillages] = useState<string[]>([])
  const [governorate, setGovernorate] = useState("")
  const [directorate, setDirectorate] = useState("")
  const [subDistrict, setSubDistrict] = useState("")
  const [village, setVillage] = useState("")
  const [locationLoading, setLocationLoading] = useState(false)

  const [date, setDate] = useState("")
  const [dateEnd, setDateEnd] = useState("")
  const [goal, setGoal] = useState("")
  const [officer, setOfficer] = useState("")
  const [result, setResult] = useState("")
  const [monitoringFiles, setMonitoringFiles] = useState<File[]>([])

  const loadMonitorings = useCallback(async () => {
    setLoading(true)
    setLoadError("")
    try {
      const response = await fetch("/api/field-monitoring", { cache: "no-store", credentials: "same-origin" })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "تعذر جلب تقارير المتابعة.")
      setMonitorings((Array.isArray(payload.items) ? payload.items : []).map((item: any) => ({
        id: String(item.id),
        projectNumbers: Array.isArray(item.projectNumbers) && item.projectNumbers.length ? item.projectNumbers : [String(item.projectNumber || "")],
        projectNames: Array.isArray(item.projectNames) && item.projectNames.length ? item.projectNames : [String(item.projectName || "")],
        date: String(item.visitStartDate || "").slice(0, 10),
        location: [item.governorate, item.directorate, item.subDistrict, item.village].filter(Boolean).join(" / ") || String(item.location || ""),
        officer: String(item.team || ""),
        result: String(item.result || ""),
        attachments: Array.isArray(item.attachments) ? item.attachments.map((file: any) => ({ id: String(file.id), fileName: String(file.fileName) })) : [],
      })))
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "تعذر جلب التقارير.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadMonitorings() }, [loadMonitorings])

  useEffect(() => {
    let cancelled = false
    fetch("/api/reference-data?kind=branch-context", { cache: "no-store", credentials: "same-origin" })
      .then(async response => {
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || "تعذر تحديد محافظات الفرع.")
        return payload as { governorates?: string[]; defaultGovernorate?: string }
      })
      .then(payload => {
        if (cancelled) return
        const values = Array.isArray(payload.governorates) ? payload.governorates : []
        setGovernorates(values)
        if (payload.defaultGovernorate) setGovernorate(payload.defaultGovernorate)
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل المحافظات.") })
    return () => { cancelled = true }
  }, [])

  const loadLocationOptions = useCallback(async (level: LocationLevel, values: { governorate: string; directorate?: string; subDistrict?: string }) => {
    const params = new URLSearchParams({ kind: "locations", level, governorate: values.governorate })
    if (values.directorate) params.set("directorate", values.directorate)
    if (values.subDistrict) params.set("subDistrict", values.subDistrict)
    const response = await fetch(`/api/reference-data?${params.toString()}`, { cache: "no-store", credentials: "same-origin" })
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.error || "تعذر تحميل خيارات الموقع.")
    return Array.isArray(payload.items) ? payload.items as string[] : []
  }, [])

  useEffect(() => {
    if (!governorate) { setDirectorates([]); return }
    let cancelled = false
    setLocationLoading(true)
    loadLocationOptions("directorates", { governorate })
      .then(items => { if (!cancelled) setDirectorates(items) })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل المديريات.") })
      .finally(() => { if (!cancelled) setLocationLoading(false) })
    return () => { cancelled = true }
  }, [governorate, loadLocationOptions])

  useEffect(() => {
    if (!governorate || !directorate) { setSubDistricts([]); return }
    let cancelled = false
    setLocationLoading(true)
    loadLocationOptions("subDistricts", { governorate, directorate })
      .then(items => { if (!cancelled) setSubDistricts(items) })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل العزل.") })
      .finally(() => { if (!cancelled) setLocationLoading(false) })
    return () => { cancelled = true }
  }, [governorate, directorate, loadLocationOptions])

  useEffect(() => {
    if (!governorate || !directorate || !subDistrict) { setVillages([]); return }
    let cancelled = false
    setLocationLoading(true)
    loadLocationOptions("villages", { governorate, directorate, subDistrict })
      .then(items => { if (!cancelled) setVillages(items) })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل القرى والأحياء.") })
      .finally(() => { if (!cancelled) setLocationLoading(false) })
    return () => { cancelled = true }
  }, [governorate, directorate, subDistrict, loadLocationOptions])

  const selectProject = (project: ReferenceProjectOption) => {
    setSelectedProjects(current => {
      if (projectMode === "SINGLE") return [project]
      if (current.some(item => item.id === project.id)) return current
      if (current.length >= 25) {
        toast.error("يمكن اختيار 25 مشروعاً كحد أقصى للزيارة الواحدة.")
        return current
      }
      return [...current, project]
    })
    setProjectQuery("")
  }

  const resetForm = () => {
    setProjectMode("SINGLE")
    setProjectQuery("")
    setSelectedProjects([])
    setDirectorate("")
    setSubDistrict("")
    setVillage("")
    setDate("")
    setDateEnd("")
    setGoal("")
    setOfficer("")
    setResult("")
    setMonitoringFiles([])
  }

  const handleAdd = async () => {
    if (saving) return
    if (!selectedProjects.length || !date || !dateEnd || dateEnd < date || !goal.trim() || !officer.trim() || result.trim().length < 5) {
      toast.error("اختر مشروعاً واحداً على الأقل، وأكمل فترة الزيارة وهدفها والفريق والنتائج.")
      return
    }
    setSaving(true)
    try {
      const form = new FormData()
      form.append("payload", JSON.stringify({
        projectNumbers: selectedProjects.map(project => project.id),
        visitStartDate: date,
        visitEndDate: dateEnd,
        governorate,
        directorate,
        subDistrict,
        village,
        team: officer,
        goal,
        result,
      }))
      monitoringFiles.forEach(file => form.append("attachments", file))
      const response = await fetch("/api/field-monitoring", { method: "POST", credentials: "same-origin", body: form })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "تعذر حفظ تقرير المتابعة.")
      toast.success("تم حفظ تقرير الزيارة وربطه بالمشاريع المحددة.")
      resetForm()
      await loadMonitorings()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ التقرير. لم يتم تأكيد العملية.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 text-right sm:p-6" dir="rtl">
      <header className="rounded-xl border border-border border-r-4 border-r-primary bg-card p-5 shadow-sm">
        <h1 className="text-xl font-bold text-foreground">المتابعة الميدانية والرقابة</h1>
        <p className="mt-1 text-sm text-muted-foreground">توثيق الزيارات الميدانية ومتابعة المشاريع والملاحظات والنتائج والتقارير المرتبطة بها.</p>
      </header>

      <Card>
        <CardHeader className="border-b bg-muted/30 py-3">
          <CardTitle className="text-base">بيانات الزيارة الميدانية</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 p-4 sm:p-6">
          <section className="space-y-3">
            <h2 className="font-semibold">المشاريع المستهدفة بالزيارة</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border p-3">
                <input type="radio" name="projectMode" checked={projectMode === "SINGLE"} onChange={() => { setProjectMode("SINGLE"); setSelectedProjects(current => current.slice(0, 1)) }} />
                <span className="text-sm">مشروع فردي</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border p-3">
                <input type="radio" name="projectMode" checked={projectMode === "MULTIPLE"} onChange={() => setProjectMode("MULTIPLE")} />
                <span className="text-sm">مشاريع متعددة</span>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
              <ProjectReferencePicker
                value={projectQuery}
                selectedName=""
                onChange={setProjectQuery}
                onSelect={selectProject}
                label="البحث برقم المشروع أو اسمه"
              />
              <div>
                <label className="mb-1 block text-sm font-semibold">عدد المشاريع المستهدفة</label>
                <Input value={String(selectedProjects.length)} readOnly aria-readonly="true" />
              </div>
            </div>
            {selectedProjects.length > 0 && (
              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                <p className="text-sm font-semibold">المشاريع المختارة ({selectedProjects.length})</p>
                {selectedProjects.map(project => (
                  <div key={project.id} className="rounded-md bg-card px-3 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><b className="font-mono">{project.id}</b><span className="mr-2 font-semibold">{project.name}</span></div>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedProjects(current => current.filter(item => item.id !== project.id))}>إزالة</Button>
                    </div>
                    {(project.sector || project.funder || project.officer) && <p className="mt-2 text-xs text-muted-foreground">{[project.sector && `القطاع: ${project.sector}`, project.funder && `الممول: ${project.funder}`, project.officer && `ضابط المشروع: ${project.officer}`].filter(Boolean).join(" · ")}</p>}
                    {project.details && Object.values(project.details).some(value => value.trim()) && (
                      <details open className="mt-2 rounded border p-2 text-xs">
                        <summary className="cursor-pointer font-semibold text-primary">عرض جميع بيانات المشروع المستردة من المرجع</summary>
                        <dl className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {Object.entries(project.details).filter(([, value]) => value.trim()).map(([key, value]) => <div key={key} className="border-b pb-1"><dt className="text-muted-foreground">{key}</dt><dd className="break-words font-medium">{value}</dd></div>)}
                        </dl>
                      </details>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 border-t pt-4">
            <h2 className="font-semibold">بيانات المواقع</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div><label className="mb-1 block text-sm font-semibold">المحافظة</label><select value={governorate} onChange={event => { setGovernorate(event.target.value); setDirectorate(""); setSubDistrict(""); setVillage("") }} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">اختر المحافظة</option>{governorates.map(item => <option key={item} value={item}>{item}</option>)}</select></div>
              <div><label className="mb-1 block text-sm font-semibold">المديرية</label><select value={directorate} onChange={event => { setDirectorate(event.target.value); setSubDistrict(""); setVillage("") }} disabled={!governorate || locationLoading} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">اختر المديرية</option>{directorates.map(item => <option key={item} value={item}>{item}</option>)}</select></div>
              <div><label className="mb-1 block text-sm font-semibold">العزلة</label><select value={subDistrict} onChange={event => { setSubDistrict(event.target.value); setVillage("") }} disabled={!directorate || locationLoading} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">اختر العزلة</option>{subDistricts.map(item => <option key={item} value={item}>{item}</option>)}</select></div>
              <div><label className="mb-1 block text-sm font-semibold">القرية / الحي</label><select value={village} onChange={event => setVillage(event.target.value)} disabled={!subDistrict || locationLoading} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">اختر القرية أو الحي</option>{villages.map(item => <option key={item} value={item}>{item}</option>)}</select></div>
            </div>
            {locationLoading && <p className="text-xs text-muted-foreground">جارٍ استرداد بيانات المواقع من قاعدة البيانات المرجعية...</p>}
          </section>

          <section className="space-y-3 border-t pt-4">
            <h2 className="font-semibold">تفاصيل الزيارة</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div><label className="mb-1 block text-sm font-semibold">تاريخ بداية الزيارة *</label><Input type="date" value={date} onChange={event => setDate(event.target.value)} /></div>
              <div><label className="mb-1 block text-sm font-semibold">تاريخ نهاية الزيارة *</label><Input type="date" min={date || undefined} value={dateEnd} onChange={event => setDateEnd(event.target.value)} /></div>
              <div className="sm:col-span-2"><label className="mb-1 block text-sm font-semibold">الفريق / ضابط المشروع *</label><Input value={officer} onChange={event => setOfficer(event.target.value)} placeholder="اسم الفريق أو المختص المسؤول" /></div>
            </div>
            <div><label className="mb-1 block text-sm font-semibold">هدف الزيارة *</label><Textarea rows={2} value={goal} onChange={event => setGoal(event.target.value)} placeholder="حدد هدف الزيارة الميدانية..." /></div>
            <div><label className="mb-1 block text-sm font-semibold">نتائج المتابعة والملاحظات والتقرير *</label><Textarea rows={4} value={result} onChange={event => setResult(event.target.value)} placeholder="اكتب نتائج المتابعة والملاحظات الإدارية والفنية والتوصيات..." /></div>
            <div>
              <label className="mb-1 block text-sm font-semibold">مرفقات الزيارة (PDF / JPG / PNG، حتى 5 ملفات)</label>
              <Input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple onChange={event => setMonitoringFiles(Array.from(event.target.files || []))} />
              <p className="mt-1 text-xs text-muted-foreground">{monitoringFiles.length ? monitoringFiles.map(file => file.name).join("، ") : "يمكن إرفاق حتى 5 ملفات، 8 ميجابايت لكل ملف."}</p>
            </div>
          </section>
          <div className="flex justify-end border-t pt-4"><Button onClick={handleAdd} disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ تقرير الزيارة الميدانية"}</Button></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b bg-muted/30 py-3"><CardTitle className="text-base">سجل تقارير المتابعة الميدانية</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-4">
          {loading && <p className="p-4 text-center text-sm text-muted-foreground">جارٍ تحميل التقارير...</p>}
          {loadError && <p className="p-4 text-center text-sm text-destructive">{loadError}</p>}
          {!loading && !loadError && monitorings.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">لا توجد تقارير متابعة مسجلة لهذا النطاق.</p>}
          {!loading && !loadError && monitorings.length > 0 && (
            <table className="w-full min-w-[850px] border-collapse text-sm">
              <thead><tr className="border-b bg-muted/40"><th className="p-3 text-right">#</th><th className="p-3 text-right">المشاريع</th><th className="p-3 text-right">تاريخ الزيارة</th><th className="p-3 text-right">الموقع</th><th className="p-3 text-right">الفريق</th><th className="p-3 text-right">النتائج</th><th className="p-3 text-right">المرفقات</th></tr></thead>
              <tbody>{monitorings.map((item, index) => (
                <tr key={item.id} className="border-b align-top hover:bg-muted/20">
                  <td className="p-3">{index + 1}</td>
                  <td className="p-3"><div className="space-y-1">{item.projectNumbers.map((number, projectIndex) => <div key={number} className="font-semibold">{number} — {item.projectNames[projectIndex] || ""}</div>)}</div></td>
                  <td className="p-3 whitespace-nowrap">{item.date}</td>
                  <td className="p-3">{item.location || "—"}</td>
                  <td className="p-3">{item.officer}</td>
                  <td className="max-w-sm whitespace-pre-wrap p-3">{item.result}</td>
                  <td className="p-3">{item.attachments.length ? item.attachments.map(file => <a key={file.id} className="block text-primary underline" href={`/api/field-monitoring/attachments/${file.id}`} target="_blank" rel="noreferrer">{file.fileName}</a>) : "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
