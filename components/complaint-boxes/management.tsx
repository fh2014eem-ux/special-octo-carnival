"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

type Project = { id: string; name: string; branch?: string }
type ProjectTeamMember = { id: string; fullName: string; staffCode: string | null; role: { roleCode: string; roleName: string } }
const FORM_TEAM_ROLE_CODES = new Set(["CONSULTANT_ENGINEER", "COMMUNITY_CONSULTANT", "RESIDENT_TECHNICIAN", "AWARENESS_CONSULTANT", "SAVINGS_EMPOWERMENT_TRAINING_CONSULTANT"])
type Attachment = { id: string; fileName: string; mimeType: string; fileSize: number; createdAt: string }
type Box = {
  boxNumber: string; projectNumber: string; projectName: string; installLocation: string
  installDate: string; reasonForPlace: string; chosenBy: string; boxCount: number
  sourceType?: string | null; sourceAwarenessId?: string | null; sourceBoxIndex?: number | null
  status: string; notInstalledReason?: string | null; funder?: string | null; governorate?: string | null
  projectTeamSnapshot?: Array<{ roleName: string; fullName: string }>
  createdAt: string; attachments: Attachment[]
}
type Minute = {
  id: string; minuteNumber: string; boxNumber: string; projectNumber: string; projectName: string
  openingDate: string; expectedDate: string; minutesDate: string; deliveryDate: string; entryDate: string
  totalOperations: number; complaintsCount: number; reportsCount: number; requestsCount: number
  proposalsCount: number; inquiriesCount: number; praisesCount: number; rejectedAttachments: number
  rejectionReasons?: string | null; delayStatus: string
  projectTeamSnapshot?: Array<{ roleName: string; fullName: string }>
  funder?: string | null; branch?: string
  createdAt: string; attachments: Attachment[]
}

function displayBoxNumber(value: string) {
  if (value.startsWith("AWR-") || value.startsWith("SYS-MAN-") || /^BOX-.+-.+$/.test(value)) return "غير مرقم"
  return value || "غير مرقم"
}

export default function ComplaintBoxesPage({ fixedTab }: { fixedTab?: "boxes" | "minutes" } = {}) {
  const [activeTab, setActiveTab] = useState<"boxes" | "minutes">(fixedTab || "boxes")
  const [recordTab, setRecordTab] = useState<"view" | "create">("view")
  const [projects, setProjects] = useState<Project[]>([])
  const [searchProjectNo, setSearchProjectNo] = useState("")
  const [searchProjectName, setSearchProjectName] = useState("")
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [boxes, setBoxes] = useState<Box[]>([])
  const [minutes, setMinutes] = useState<Minute[]>([])
  const [teamMembers, setTeamMembers] = useState<ProjectTeamMember[]>([])
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([])
  const [boxProjectFilter, setBoxProjectFilter] = useState("")
  const [boxFunderFilter, setBoxFunderFilter] = useState("")
  const [boxGovernorateFilter, setBoxGovernorateFilter] = useState("")
  const [boxStatusFilter, setBoxStatusFilter] = useState("")
  const [minuteProjectFilter, setMinuteProjectFilter] = useState("")
  const [minuteBoxFilter, setMinuteBoxFilter] = useState("")
  const [minuteFunderFilter, setMinuteFunderFilter] = useState("")
  const [minuteBranchFilter, setMinuteBranchFilter] = useState("")
  const [minuteDelayFilter, setMinuteDelayFilter] = useState("")
  const [minuteOperationsFilter, setMinuteOperationsFilter] = useState("all")
  const [minuteFrom, setMinuteFrom] = useState("")
  const [minuteTo, setMinuteTo] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [boxNumber, setBoxNumber] = useState("")
  const [boxesCount, setBoxesCount] = useState(1)
  const [installDate, setInstallDate] = useState("")
  const [boxLocation, setBoxLocation] = useState("")
  const [boxReason, setBoxReason] = useState("")
  const [boxChosenBy, setBoxChosenBy] = useState("")
  const [boxStatus, setBoxStatus] = useState("يعمل")
  const [notInstalledReason, setNotInstalledReason] = useState("")
  const [boxFiles, setBoxFiles] = useState<File[]>([])

  const [selectedBoxId, setSelectedBoxId] = useState("")
  const selectedBox = boxes.find(box => box.boxNumber === selectedBoxId) || null
  const [minutesOpeningDate, setMinutesOpeningDate] = useState("")
  const [minutesDate, setMinutesDate] = useState("")
  const [deliveryDate, setDeliveryDate] = useState("")
  const [expectedDate, setExpectedDate] = useState("")
  const [openingCommittee, setOpeningCommittee] = useState("")
  const [minuteFiles, setMinuteFiles] = useState<File[]>([])
  const [totalAccepted, setTotalAccepted] = useState(0)
  const [totalRejected, setTotalRejected] = useState(0)
  const [rejectionReason, setRejectionReason] = useState("")
  const [complaints, setComplaints] = useState(0)
  const [reports, setReports] = useState(0)
  const [requests, setRequests] = useState(0)
  const [suggestions, setSuggestions] = useState(0)
  const [inquiries, setInquiries] = useState(0)
  const [compliments, setCompliments] = useState(0)

  const loadRecords = useCallback(async () => {
    setLoading(true)
    try {
      const [boxResponse, minuteResponse] = await Promise.all([
        fetch("/api/complaint-boxes?kind=boxes", { cache: "no-store" }),
        fetch("/api/complaint-boxes?kind=minutes", { cache: "no-store" }),
      ])
      const [boxData, minuteData] = await Promise.all([boxResponse.json(), minuteResponse.json()])
      if (!boxResponse.ok) throw new Error(boxData.error || "تعذر جلب الصناديق.")
      if (!minuteResponse.ok) throw new Error(minuteData.error || "تعذر جلب المحاضر.")
      setBoxes(Array.isArray(boxData.items) ? boxData.items : [])
      setMinutes(Array.isArray(minuteData.items) ? minuteData.items : [])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تحميل السجلات.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadRecords() }, [loadRecords])

  useEffect(() => {
    const number = searchProjectNo.trim()
    const name = searchProjectName.trim()
    if (!number && !name) { setProjects([]); return }
    const params = new URLSearchParams({ kind: "projects" })
    if (number) params.set("number", number)
    if (name) params.set("name", name)
    let active = true
    const load = async () => {
      try {
        const response = await fetch(`/api/reference-data?${params.toString()}`, { cache: "no-store" })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || "تعذر البحث عن المشاريع.")
        if (active) setProjects(Array.isArray(data.items) ? data.items : [])
      } catch (error) {
        if (active) toast.error(error instanceof Error ? error.message : "تعذر البحث عن المشاريع.")
      }
    }
    void load()
    return () => { active = false }
  }, [searchProjectNo, searchProjectName])


  useEffect(() => {
    const projectNumber = activeTab === "boxes" ? selectedProject?.id : selectedBox?.projectNumber
    setSelectedTeamIds([])
    if (!projectNumber) { setTeamMembers([]); return }
    let active = true
    fetch(`/api/project-team?projectNumber=${encodeURIComponent(projectNumber)}`, { cache: "no-store" })
      .then(async response => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || "تعذر جلب فريق المشروع.")
        if (active) setTeamMembers(Array.isArray(data.members) ? data.members : [])
      })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : "تعذر جلب فريق المشروع.") })
    return () => { active = false }
  }, [activeTab, selectedProject?.id, selectedBox?.projectNumber])

  const calculatedSum = useMemo(
    () => complaints + reports + requests + suggestions + inquiries + compliments,
    [complaints, reports, requests, suggestions, inquiries, compliments],
  )
  const isValidSum = calculatedSum === totalAccepted
  const filteredBoxes = boxes.filter(box =>
    (!boxProjectFilter || box.projectNumber.includes(boxProjectFilter) || box.projectName.includes(boxProjectFilter)) &&
    (!boxFunderFilter || (box.funder || "").includes(boxFunderFilter)) &&
    (!boxGovernorateFilter || (box.governorate || "").includes(boxGovernorateFilter)) &&
    (!boxStatusFilter || box.status === boxStatusFilter)
  )
  const filteredMinutes = minutes.filter(minute =>
    (!minuteProjectFilter || minute.projectNumber.includes(minuteProjectFilter) || minute.projectName.includes(minuteProjectFilter)) &&
    (!minuteBoxFilter || minute.boxNumber.includes(minuteBoxFilter)) &&
    (!minuteFunderFilter || (minute.funder || "").includes(minuteFunderFilter)) &&
    (!minuteBranchFilter || (minute.branch || "").includes(minuteBranchFilter)) &&
    (!minuteDelayFilter || minute.delayStatus === minuteDelayFilter) &&
    (minuteOperationsFilter === "all" || (minuteOperationsFilter === "yes" ? minute.totalOperations > 0 : minute.totalOperations === 0)) &&
    (!minuteFrom || minute.openingDate >= minuteFrom) &&
    (!minuteTo || minute.openingDate <= minuteTo)
  )
  function exportHref(kind: "boxes" | "minutes") {
    const params = new URLSearchParams({ kind })
    const values = kind === "boxes"
      ? { projectNumber: boxProjectFilter, funder: boxFunderFilter, governorate: boxGovernorateFilter, status: boxStatusFilter }
      : { projectNumber: minuteProjectFilter, boxNumber: minuteBoxFilter, funder: minuteFunderFilter, branch: minuteBranchFilter, delayStatus: minuteDelayFilter, hasOperations: minuteOperationsFilter, from: minuteFrom, to: minuteTo }
    for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
    return `/api/complaint-boxes/export?${params.toString()}`
  }
  const delay = useMemo(() => {
    if (!expectedDate || !minutesOpeningDate) return "—"
    const days = Math.ceil((Date.parse(minutesOpeningDate) - Date.parse(expectedDate)) / 86400000)
    return days <= 0 ? "ضمن المدة" : days <= 3 ? "تأخير بسيط" : "متأخر"
  }, [expectedDate, minutesOpeningDate])

  async function saveBox() {
    if (!selectedProject) { toast.error("يرجى اختيار المشروع من المرجع المركزي."); return }
    setSaving(true)
    try {
      const form = new FormData()
      form.append("payload", JSON.stringify({
        kind: "box", projectNumber: selectedProject.id, boxNumber, boxCount: boxesCount,
        installDate, installLocation: boxLocation, reasonForPlace: boxReason, chosenBy: boxChosenBy,
        status: boxStatus, notInstalledReason,
        teamAssignmentIds: selectedTeamIds,
      }))
      boxFiles.forEach(file => form.append("attachments", file))
      const response = await fetch("/api/complaint-boxes", { method: "POST", body: form })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "تعذر حفظ الصندوق.")
      toast.success("تم حفظ الصندوق ومرفقاته في قاعدة البيانات.")
      setBoxNumber(""); setBoxesCount(1); setInstallDate(""); setBoxLocation(""); setBoxReason(""); setBoxChosenBy(""); setBoxStatus("يعمل"); setNotInstalledReason(""); setBoxFiles([])
      await loadRecords()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ الصندوق.")
    } finally { setSaving(false) }
  }

  async function saveMinute() {
    if (!selectedBox) { toast.error("يرجى اختيار صندوق مسجل."); return }
    if (!minutesOpeningDate || !expectedDate || !minutesDate || !deliveryDate || !openingCommittee.trim()) {
      toast.error("يرجى استكمال تواريخ الفتح والتسليم وتاريخ المحضر واسم لجنة الفتح.")
      return
    }
    if (minuteFiles.length === 0) { toast.error("لا يمكن حفظ محضر الفتح دون إرفاق مستند واحد على الأقل."); return }
    if (totalRejected > 0 && !rejectionReason.trim()) { toast.error("يرجى إدخال سبب رفض الوثائق."); return }
    if (!isValidSum) { toast.error("مجموع أنواع العمليات يجب أن يساوي إجمالي الوثائق المقبولة."); return }
    setSaving(true)
    try {
      const form = new FormData()
      form.append("payload", JSON.stringify({
        kind: "minute", projectNumber: selectedBox.projectNumber, boxNumber: selectedBox.boxNumber,
        openingDate: minutesOpeningDate, expectedDate, minutesDate, deliveryDate,
        entryDate: new Date().toISOString().slice(0, 10), openingCommittee,
        totalAccepted, totalRejected, rejectionReason, complaints, reports, requests,
        teamAssignmentIds: selectedTeamIds,
        proposals: suggestions, inquiries, praises: compliments,
      }))
      minuteFiles.forEach(file => form.append("attachments", file))
      const response = await fetch("/api/complaint-boxes", { method: "POST", body: form })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "تعذر حفظ المحضر.")
      toast.success(`تم حفظ المحضر رقم ${data.item.minuteNumber}.`)
      setSelectedBoxId(""); setOpeningCommittee(""); setTotalAccepted(0); setTotalRejected(0)
      setComplaints(0); setReports(0); setRequests(0); setSuggestions(0); setInquiries(0); setCompliments(0)
      setRejectionReason(""); setMinuteFiles([])
      await loadRecords()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ المحضر.")
    } finally { setSaving(false) }
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6 dir-rtl text-right font-sans">
      <div className="bg-white p-6 rounded-2xl shadow-sm border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-l-4 border-l-blue-900">
        <div>
          <h1 className="text-xl font-black text-slate-900">{fixedTab === "boxes" ? "صناديق الشكاوى الميدانية" : fixedTab === "minutes" ? "محاضر فتح صناديق الشكاوى" : "إدارة صناديق الشكاوى ومحاضر الفتح"}</h1>
          <p className="text-xs text-slate-500 mt-1">السجلات المعروضة والمحفوظة من قاعدة البيانات المركزية</p>
        </div>
        {!fixedTab && <div className="flex flex-wrap gap-2 text-xs font-bold">
          <Button variant={activeTab === "boxes" ? "default" : "outline"} onClick={() => setActiveTab("boxes")}>صناديق الشكاوى الميدانية</Button>
          <Button variant={activeTab === "minutes" ? "default" : "outline"} onClick={() => setActiveTab("minutes")}>محاضر فتح صناديق الشكاوى</Button>
        </div>}
      </div>

      {fixedTab && <div className="flex flex-wrap gap-2 text-xs font-bold">
        <Button variant={recordTab === "view" ? "default" : "outline"} onClick={() => setRecordTab("view")}>عرض البيانات والإحصائيات</Button>
        <Button variant={recordTab === "create" ? "default" : "outline"} onClick={() => setRecordTab("create")}>{fixedTab === "boxes" ? "إضافة صندوق جديد" : "إدراج محضر"}</Button>
      </div>}

      <div className="flex justify-end">
        <Button variant="outline" onClick={() => void loadRecords()} disabled={loading}>تحديث السجلات</Button>
      </div>

      {activeTab === "boxes" && <div className="space-y-6">
{recordTab === "create" && (
                <Card className="border bg-white shadow-sm">
          <CardHeader className="bg-slate-50 border-b py-3"><CardTitle className="text-sm font-bold">تسجيل صندوق شكاوى ميداني جديد</CardTitle></CardHeader>
          <CardContent className="p-6 space-y-4 text-xs">
            <div className="bg-slate-50 p-4 rounded-xl border space-y-3">
              <span className="font-bold text-blue-900">اختيار المشروع من المرجع المركزي</span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div><label className="block font-semibold mb-1">رقم المشروع</label><Input value={searchProjectNo} onChange={event => { setSearchProjectNo(event.target.value); setSelectedProject(null) }} placeholder="ابحث برقم المشروع" /></div>
                <div><label className="block font-semibold mb-1">اسم المشروع</label><Input value={searchProjectName} onChange={event => { setSearchProjectName(event.target.value); setSelectedProject(null) }} placeholder="ابحث باسم المشروع" /></div>
              </div>
              {!selectedProject && projects.length > 0 && <div className="max-h-40 overflow-y-auto border bg-white rounded-lg p-2 space-y-1">
                {projects.map(project => <button type="button" key={project.id} onClick={() => { setSelectedProject(project); setSearchProjectNo(project.id); setSearchProjectName(project.name); setBoxNumber(""); setProjects([]) }} className="w-full p-2 hover:bg-blue-50 rounded flex justify-between gap-3 text-right">
                  <span className="font-bold font-mono text-blue-900">{project.id}</span><span>{project.name}</span>
                </button>)}
              </div>}
              {selectedProject && <div className="p-3 bg-blue-50 border rounded-lg text-blue-900">المشروع المحدد: <b>{selectedProject.id} — {selectedProject.name}</b> <Button variant="ghost" size="sm" onClick={() => setSelectedProject(null)}>تغيير</Button></div>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><label className="block font-semibold mb-1">رقم الصندوق (إن وجد)</label><Input value={boxNumber} onChange={event => setBoxNumber(event.target.value)} placeholder="اختياري — اتركه فارغاً إذا لم يوجد رقم مطبوع" /></div>
              <div><label className="block font-semibold mb-1">حالة الصندوق *</label><select value={boxStatus} onChange={event => setBoxStatus(event.target.value)} className="w-full rounded-md border bg-white px-3 py-2"><option value="يعمل">تعمل</option><option value="متوقف مؤقتاً">متوقفة مؤقتاً</option><option value="لم تُركّب">لم تُركّب</option></select></div>
              {boxStatus === "لم تُركّب" ? (
                <div className="md:col-span-2"><label className="block font-semibold mb-1">سبب عدم تركيب الصندوق *</label><Input value={notInstalledReason} onChange={event => setNotInstalledReason(event.target.value)} placeholder="اذكر سبب عدم التركيب" /></div>
              ) : (
                <>
                  <div><label className="block font-semibold mb-1">عدد الصناديق *</label><Input type="number" min="1" value={boxesCount} onChange={event => setBoxesCount(Number(event.target.value))} /></div>
                  <div><label className="block font-semibold mb-1">تاريخ التعليق *</label><Input type="date" value={installDate} onChange={event => setInstallDate(event.target.value)} /></div>
                  <div><label className="block font-semibold mb-1">مكان التعليق *</label><Input value={boxLocation} onChange={event => setBoxLocation(event.target.value)} /></div>
                  <div><label className="block font-semibold mb-1">سبب اختيار المكان *</label><Input value={boxReason} onChange={event => setBoxReason(event.target.value)} /></div>
                  <div><label className="block font-semibold mb-1">من اختار المكان؟ *</label><Input value={boxChosenBy} onChange={event => setBoxChosenBy(event.target.value)} /></div>
                </>
              )}
            </div>
            <div className="rounded-lg border bg-blue-50/40 p-3 space-y-2">
              <p className="font-bold text-blue-900">فريق المشروع المرتبط بالصندوق (اختيار متعدد)</p>
              {teamMembers.some(member => FORM_TEAM_ROLE_CODES.has(member.role.roleCode)) ? <div className="grid gap-2 sm:grid-cols-2">{teamMembers.filter(member => FORM_TEAM_ROLE_CODES.has(member.role.roleCode)).map(member => <label key={member.id} className="flex items-center gap-2 rounded border bg-white p-2"><input type="checkbox" checked={selectedTeamIds.includes(member.id)} onChange={event => setSelectedTeamIds(current => event.target.checked ? [...current, member.id] : current.filter(id => id !== member.id))} /><span>{member.role.roleName}: {member.fullName}</span></label>)}</div> : <p className="text-slate-500">لا توجد عضويات فريق نشطة مرتبطة بالمشروع المحدد.</p>}
            </div>
            <div><label className="block font-semibold mb-1">صور الصندوق أو مستنداته (PDF / JPG / PNG، حتى 5 ملفات)</label><Input key={boxFiles.length ? "box-files-selected" : "box-files-empty"} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple onChange={event => setBoxFiles(Array.from(event.target.files || []))} /><p className="mt-1 text-slate-500">{boxFiles.length ? boxFiles.map(file => file.name).join("، ") : "يمكن إرفاق حتى 5 ملفات، 8 ميجابايت لكل ملف."}</p></div>
            <div className="flex justify-end"><Button onClick={() => void saveBox()} disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ الصندوق"}</Button></div>
          </CardContent>
        </Card>
      )}
      {recordTab === "view" && (
        <>
                <div className="grid gap-2 rounded-lg border bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <Input value={boxProjectFilter} onChange={event => setBoxProjectFilter(event.target.value)} placeholder="فلترة بالمشروع أو رقمه" />
          <Input value={boxFunderFilter} onChange={event => setBoxFunderFilter(event.target.value)} placeholder="الممول" />
          <Input value={boxGovernorateFilter} onChange={event => setBoxGovernorateFilter(event.target.value)} placeholder="المحافظة" />
          <select value={boxStatusFilter} onChange={event => setBoxStatusFilter(event.target.value)} className="rounded-md border bg-white px-2"><option value="">كل حالات الصندوق</option><option value="يعمل">تعمل</option><option value="متوقف مؤقتاً">متوقفة مؤقتاً</option><option value="لم تُركّب">لم تُركّب</option></select>
          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2"><span>السجلات المطابقة: {filteredBoxes.length}</span><a href={exportHref("boxes")} className="rounded bg-blue-900 px-4 py-2 font-bold text-white">تصدير Excel حسب الفلاتر</a></div>
        </div>
        <Card><CardHeader><CardTitle className="text-sm">سجل صناديق الشكاوى الميدانية</CardTitle></CardHeader><CardContent className="overflow-x-auto text-xs">
          {loading ? <p className="p-4">جارٍ تحميل السجلات...</p> : <table className="w-full text-right"><thead className="bg-slate-100"><tr>{["رقم الصندوق","رقم المشروع","اسم المشروع","الممول","المحافظة","مصدر التسجيل","عدد الصناديق","مكان التعليق","تاريخ التركيب","من اختار المكان","الحالة","فريق المشروع","المرفقات"].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>
            {filteredBoxes.map(box => <tr key={box.boxNumber} className="border-b"><td className="p-2 font-bold">{displayBoxNumber(box.boxNumber)}</td><td className="p-2">{box.projectNumber}</td><td className="p-2">{box.projectName}</td><td className="p-2">{box.funder || "—"}</td><td className="p-2">{box.governorate || "—"}</td><td className="p-2">{box.sourceType === "AWARENESS" ? "تقرير توعية ميدانية" : "تسجيل مباشر"}</td><td className="p-2">{box.boxCount}</td><td className="p-2">{box.installLocation}</td><td className="p-2">{box.installDate}</td><td className="p-2">{box.chosenBy}</td><td className="p-2">{box.status}{box.notInstalledReason ? <p className="text-rose-700">{box.notInstalledReason}</p> : null}</td><td className="p-2">{box.projectTeamSnapshot?.map(member => `${member.roleName}: ${member.fullName}`).join("، ") || "—"}</td><td className="p-2">{box.attachments?.map(file => <a key={file.id} className="block text-blue-700 underline" href={`/api/complaint-boxes/attachments/${file.id}`} target="_blank" rel="noreferrer">{file.fileName}</a>)}</td></tr>)}
            {!filteredBoxes.length && <tr><td colSpan={13} className="p-6 text-center text-slate-500">لا توجد صناديق مسجلة في قاعدة البيانات.</td></tr>}
          </tbody></table>}
        </CardContent></Card>
        </>
      )}
      </div>}

      {activeTab === "minutes" && <div className="space-y-6">
{recordTab === "create" && (
                <Card className="border bg-white shadow-sm"><CardHeader className="bg-slate-50 border-b py-3"><CardTitle className="text-sm font-bold">تسجيل محضر فتح صندوق شكاوى</CardTitle></CardHeader>
          <CardContent className="p-6 space-y-5 text-xs">
            <div><label className="block font-semibold mb-1">اختيار الصندوق *</label><select value={selectedBoxId} onChange={event => setSelectedBoxId(event.target.value)} className="w-full p-2 border rounded-lg bg-white"><option value="">-- اختر صندوقاً مسجلاً --</option>{boxes.map(box => <option key={box.boxNumber} value={box.boxNumber}>{displayBoxNumber(box.boxNumber)} | {box.projectNumber} — {box.projectName} | {box.installLocation} | {box.installDate} | {box.sourceType === "AWARENESS" ? "من التوعية" : "مباشر"} | العدد: {box.boxCount}</option>)}</select></div>
            {selectedBox && <p className="p-3 bg-blue-50 rounded-lg">الصندوق: <b>{displayBoxNumber(selectedBox.boxNumber)}</b> — المشروع: <b>{selectedBox.projectNumber} / {selectedBox.projectName}</b> — المصدر: <b>{selectedBox.sourceType === "AWARENESS" ? "تقرير توعية ميدانية" : "تسجيل مباشر"}</b> — عدد الصناديق المرتبط: <b>{selectedBox.boxCount}</b></p>}
            <div className="rounded-lg border bg-blue-50/40 p-3 space-y-2">
              <p className="font-bold text-blue-900">فريق المشروع المرتبط بالمحضر (اختيار متعدد)</p>
              {teamMembers.some(member => FORM_TEAM_ROLE_CODES.has(member.role.roleCode)) ? <div className="grid gap-2 sm:grid-cols-2">{teamMembers.filter(member => FORM_TEAM_ROLE_CODES.has(member.role.roleCode)).map(member => <label key={member.id} className="flex items-center gap-2 rounded border bg-white p-2"><input type="checkbox" checked={selectedTeamIds.includes(member.id)} onChange={event => setSelectedTeamIds(current => event.target.checked ? [...current, member.id] : current.filter(id => id !== member.id))} /><span>{member.role.roleName}: {member.fullName}</span></label>)}</div> : <p className="text-slate-500">لا توجد عضويات فريق نشطة مرتبطة بالمشروع المحدد.</p>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <div><label className="block mb-1">تاريخ الفتح المتوقع *</label><Input type="date" value={expectedDate} onChange={event => setExpectedDate(event.target.value)} /></div>
              <div><label className="block mb-1">تاريخ الفتح *</label><Input type="date" value={minutesOpeningDate} onChange={event => setMinutesOpeningDate(event.target.value)} /></div>
              <div><label className="block mb-1">تاريخ المحضر *</label><Input type="date" value={minutesDate} onChange={event => setMinutesDate(event.target.value)} /></div>
              <div><label className="block mb-1">تاريخ التسليم *</label><Input type="date" value={deliveryDate} onChange={event => setDeliveryDate(event.target.value)} /></div>
              <div><label className="block mb-1">لجنة الفتح *</label><Input value={openingCommittee} onChange={event => setOpeningCommittee(event.target.value)} placeholder="أسماء/تشكيل اللجنة" /></div>
            </div>
            <div className="p-3 bg-slate-900 text-white rounded-lg font-bold">حالة الالتزام بموعد الفتح: {delay}</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div><label className="block mb-1">إجمالي المقبول *</label><Input type="number" min="0" value={totalAccepted} onChange={event => setTotalAccepted(Number(event.target.value))} /></div>
              <div><label className="block mb-1">المرفوض</label><Input type="number" min="0" value={totalRejected} onChange={event => setTotalRejected(Number(event.target.value))} /></div>
              <div><label className="block mb-1">سبب الرفض</label><Input value={rejectionReason} onChange={event => setRejectionReason(event.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              {([{label:"الشكاوى",value:complaints,set:setComplaints},{label:"البلاغات",value:reports,set:setReports},{label:"الطلبات",value:requests,set:setRequests},{label:"المقترحات",value:suggestions,set:setSuggestions},{label:"الاستعلامات",value:inquiries,set:setInquiries},{label:"الإطراءات",value:compliments,set:setCompliments}] as const).map(item => <div key={item.label}><label className="block mb-1">{item.label}</label><Input type="number" min="0" value={item.value} onChange={event => item.set(Number(event.target.value))} /></div>)}
            </div>
            <p className={isValidSum ? "text-emerald-700 font-bold" : "text-rose-700 font-bold"}>مجموع الأنواع: {calculatedSum} / {totalAccepted} {isValidSum ? "— مطابق" : "— غير مطابق"}</p>
            <div><label className="block font-semibold mb-1">مرفقات محضر الفتح (PDF / JPG / PNG، حتى 5 ملفات)</label><Input key={minuteFiles.length ? "minute-files-selected" : "minute-files-empty"} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple onChange={event => setMinuteFiles(Array.from(event.target.files || []))} /><p className="mt-1 text-slate-500">{minuteFiles.length ? minuteFiles.map(file => file.name).join("، ") : "يمكن إرفاق حتى 5 ملفات، 8 ميجابايت لكل ملف."}</p></div>
            <div className="flex justify-end"><Button onClick={() => void saveMinute()} disabled={saving || !isValidSum}>{saving ? "جارٍ الحفظ..." : "حفظ محضر الفتح"}</Button></div>
          </CardContent>
        </Card>
      )}
      {recordTab === "view" && (
        <>
                <div className="grid gap-2 rounded-lg border bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <Input value={minuteProjectFilter} onChange={event => setMinuteProjectFilter(event.target.value)} placeholder="المشروع أو رقمه" />
          <Input value={minuteBoxFilter} onChange={event => setMinuteBoxFilter(event.target.value)} placeholder="رقم الصندوق" />
          <Input value={minuteFunderFilter} onChange={event => setMinuteFunderFilter(event.target.value)} placeholder="الممول" />
          <Input value={minuteBranchFilter} onChange={event => setMinuteBranchFilter(event.target.value)} placeholder="الفرع (للمخولين)" />
          <select value={minuteDelayFilter} onChange={event => setMinuteDelayFilter(event.target.value)} className="rounded-md border bg-white px-2"><option value="">كل حالات التأخير</option><option value="ضمن المدة">ضمن المدة</option><option value="تأخير بسيط">تأخير بسيط</option><option value="متأخر">متأخر</option></select>
          <select value={minuteOperationsFilter} onChange={event => setMinuteOperationsFilter(event.target.value)} className="rounded-md border bg-white px-2"><option value="all">كل المحاضر</option><option value="yes">تتوفر فيها عمليات</option><option value="no">لا توجد عمليات</option></select>
          <Input type="date" value={minuteFrom} onChange={event => setMinuteFrom(event.target.value)} />
          <Input type="date" value={minuteTo} onChange={event => setMinuteTo(event.target.value)} />
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2"><span>السجلات المطابقة: {filteredMinutes.length}</span><a href={exportHref("minutes")} className="rounded bg-blue-900 px-4 py-2 font-bold text-white">تصدير Excel حسب الفلاتر</a></div>
        </div>
        <Card><CardHeader><CardTitle className="text-sm">سجل محاضر فتح الصناديق</CardTitle></CardHeader><CardContent className="overflow-x-auto text-xs">
          {loading ? <p className="p-4">جارٍ تحميل السجلات...</p> : <table className="w-full text-right"><thead className="bg-slate-100"><tr>{["رقم المحضر","رقم الصندوق","رقم المشروع","تاريخ الفتح","المقبول","المرفوض","التوزيع","التأخير","فريق المشروع","المرفقات"].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>
            {filteredMinutes.map(minute => <tr key={minute.id} className="border-b"><td className="p-2 font-bold">{minute.minuteNumber}</td><td className="p-2">{displayBoxNumber(minute.boxNumber)}</td><td className="p-2">{minute.projectNumber}</td><td className="p-2">{minute.openingDate}</td><td className="p-2">{minute.totalOperations}</td><td className="p-2">{minute.rejectedAttachments}</td><td className="p-2">{minute.complaintsCount} شكوى | {minute.reportsCount} بلاغ | {minute.requestsCount} طلب</td><td className="p-2">{minute.delayStatus}</td><td className="p-2">{minute.projectTeamSnapshot?.map(member => `${member.roleName}: ${member.fullName}`).join("، ") || "—"}</td><td className="p-2">{minute.attachments?.map(file => <a key={file.id} className="block text-blue-700 underline" href={`/api/complaint-boxes/attachments/${file.id}`} target="_blank" rel="noreferrer">{file.fileName}</a>)}</td></tr>)}
            {!filteredMinutes.length && <tr><td colSpan={10} className="p-6 text-center text-slate-500">لا توجد محاضر مسجلة في قاعدة البيانات.</td></tr>}
          </tbody></table>}
        </CardContent></Card>
        </>
      )}
      </div>}
    </div>
  )
}
