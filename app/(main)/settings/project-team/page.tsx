"use client"

import { useCallback, useEffect, useState } from "react"

type TeamMember = {
  id: string
  userId: string | null
  staffCode: string | null
  fullName: string
  phone: string | null
  role: { roleCode: string; roleName: string; recommendedMinimum: number; recommendedMaximum: number | null }
}
type TeamRole = { id: string; roleCode: string; roleName: string; recommendedMinimum: number; recommendedMaximum: number | null }
type PermissionRequest = {
  id: string
  projectNumber: string
  user: { name: string; username: string }
  project: { projectName: string; branch: string }
  modules: string[]
  status: string
  createdAt: string
  reviewNotes: string | null
}
const MODULES = [
  { code: "FIELD_ADMINISTRATION", label: "الإدارة الميدانية والتقارير" },
  { code: "AWARENESS_REPORT", label: "تقارير التوعية" },
  { code: "BOX_OPENING_MINUTES", label: "صناديق الشكاوى ومحاضر الفتح" },
  { code: "MONITORING", label: "المتابعة الميدانية" },
  { code: "OTHER", label: "مهام أخرى معتمدة" },
]

export default function ProjectTeamPermissionsPage() {
  const [projectNumber, setProjectNumber] = useState("")
  const [projectName, setProjectName] = useState("")
  const [members, setMembers] = useState<TeamMember[]>([])
  const [roles, setRoles] = useState<TeamRole[]>([])
  const [loadingTeam, setLoadingTeam] = useState(false)
  const [teamError, setTeamError] = useState("")
  const [modules, setModules] = useState<string[]>(["AWARENESS_REPORT"])
  const [saving, setSaving] = useState(false)
  const [requests, setRequests] = useState<PermissionRequest[]>([])
  const [canReview, setCanReview] = useState(false)
  const [reviewingId, setReviewingId] = useState("")
  const [reviewNote, setReviewNote] = useState("")
  const [notice, setNotice] = useState("")
  const [teamFile, setTeamFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [fullSnapshot, setFullSnapshot] = useState(false)
  const [importSummary, setImportSummary] = useState<{ rowsRead: number; rowsAccepted: number; rowsRejected: number; deactivated: number; validationErrors: Array<{ row: number; projectNumber: string; error: string }> } | null>(null)

  const loadRequests = useCallback(async () => {
    try {
      const response = await fetch("/api/intake/project-permissions?status=PENDING", { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "تعذر تحميل طلبات الصلاحيات.")
      setRequests(Array.isArray(data.items) ? data.items : [])
      setCanReview(data.canReview === true)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تعذر تحميل الطلبات.")
    }
  }, [])

  useEffect(() => { void loadRequests() }, [loadRequests])


  async function importTeamFile() {
    if (!teamFile) { setNotice("اختر ملف Excel لفريق المشروع."); return }
    setImporting(true)
    setNotice("")
    setImportSummary(null)
    try {
      const form = new FormData()
      form.append("file", teamFile)
      form.append("mode", fullSnapshot ? "full_snapshot" : "incremental")
      const response = await fetch("/api/project-team/import", { method: "POST", body: form })
      const data = await response.json()
      if (!response.ok && response.status !== 207) throw new Error(data.error || "تعذر استيراد فريق المشروع.")
      setImportSummary({
        rowsRead: Number(data.rowsRead || 0),
        rowsAccepted: Number(data.rowsAccepted || 0),
        rowsRejected: Number(data.rowsRejected || 0),
        deactivated: Number(data.deactivated || 0),
        validationErrors: Array.isArray(data.validationErrors) ? data.validationErrors : [],
      })
      setNotice(data.message || "اكتملت عملية الاستيراد.")
      setTeamFile(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تعذر استيراد فريق المشروع.")
    } finally { setImporting(false) }
  }

  async function searchProject() {
    const number = projectNumber.trim()
    if (!number) { setTeamError("أدخل رقم المشروع أولاً."); return }
    setLoadingTeam(true)
    setTeamError("")
    setMembers([])
    setRoles([])
    setProjectName("")
    try {
      const response = await fetch(`/api/project-team?projectNumber=${encodeURIComponent(number)}`, { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "تعذر جلب فريق المشروع.")
      setProjectName(data.project?.projectName || "")
      setMembers(Array.isArray(data.members) ? data.members : [])
      setRoles(Array.isArray(data.roles) ? data.roles : [])
    } catch (error) {
      setTeamError(error instanceof Error ? error.message : "تعذر جلب فريق المشروع.")
    } finally { setLoadingTeam(false) }
  }

  async function submitRequest() {
    if (!projectNumber.trim() || !modules.length) { setNotice("اختر المشروع ووحدة واحدة على الأقل."); return }
    setSaving(true)
    setNotice("")
    try {
      const response = await fetch("/api/intake/project-permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectNumber: projectNumber.trim(), modules }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "تعذر إرسال الطلب.")
      setNotice("تم إرسال طلب الصلاحيات إلى الاستقبال المركزي للمراجعة. لن تتفعّل الصلاحيات قبل الاعتماد.")
      await loadRequests()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تعذر إرسال الطلب.")
    } finally { setSaving(false) }
  }

  async function reviewRequest(requestId: string, decision: "APPROVE" | "REJECT") {
    if (decision === "REJECT" && !reviewNote.trim()) { setNotice("سبب الرفض مطلوب."); return }
    setReviewingId(requestId)
    setNotice("")
    try {
      const response = await fetch("/api/intake/project-permissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision, notes: reviewNote }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "تعذر حفظ قرار المراجعة.")
      setReviewNote("")
      setNotice(decision === "APPROVE" ? "تم اعتماد الطلب وتفعيل الصلاحيات المسجلة له." : "تم رفض الطلب.")
      await loadRequests()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تعذر حفظ قرار المراجعة.")
    } finally { setReviewingId("") }
  }

  return (
    <main dir="rtl" className="mx-auto max-w-6xl space-y-5 p-6 text-right">
      <header className="rounded-xl border bg-white p-5">
        <h1 className="text-xl font-black text-slate-900">فريق المشروع وصلاحيات تطبيق الهاتف</h1>
        <p className="mt-2 text-sm text-slate-600">ابحث برقم المشروع لعرض فريقه، ثم أرسل طلب صلاحيات إلى الاستقبال المركزي. تظل الصلاحيات معلّقة حتى اعتمادها.</p>
      </header>


      <section className="rounded-xl border bg-white p-5 space-y-3">
        <h2 className="font-bold">تحديث فريق المشروع من ملف Excel</h2>
        <p className="text-xs leading-6 text-slate-500">يتطلب الملف ورقة باسم «فريق_المشروع» أو أن تكون الورقة الأولى مخصصة للفريق، وبالأعمدة: رقم المشروع، الدور أو role_code، اسم العضو، واسم المستخدم (اختياري لربط الحساب)، ورمز الموظف والهاتف والتواريخ (اختيارية). يدعم تعدد الأعضاء بتكرار صف المشروع والدور. الوضع الافتراضي تزايدي ولا يعطّل عضويات سابقة.</p>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={event => { setTeamFile(event.target.files?.[0] || null); setImportSummary(null) }} className="w-full rounded-lg border p-2 text-sm" />
        <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><input type="checkbox" checked={fullSnapshot} onChange={event => setFullSnapshot(event.target.checked)} className="mt-0.5" /><span><b>الملف يمثل كشفاً كاملاً للمشاريع الموجودة فيه.</b> عند تحديد هذا الخيار، وبعد نجاح التحقق من جميع الصفوف، ستُعطّل العضويات النشطة غير الواردة في الملف لهذه المشاريع مع الاحتفاظ بتاريخها. لا تحدده للملفات الجزئية.</span></label>
        <button onClick={() => void importTeamFile()} disabled={!teamFile || importing} className="rounded-lg bg-slate-800 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">{importing ? "جارٍ فحص واستيراد الملف..." : "فحص واستيراد فريق المشروع"}</button>
        {importSummary && <div className="rounded-lg border bg-slate-50 p-3 text-sm">
          <p>الصفوف المقروءة: {importSummary.rowsRead} — المقبولة: {importSummary.rowsAccepted} — المرفوضة: {importSummary.rowsRejected} — العضويات المعطلة: {importSummary.deactivated}</p>
          {importSummary.validationErrors.length > 0 && <ul className="mt-2 list-disc space-y-1 pr-5 text-rose-700">{importSummary.validationErrors.map((error, index) => <li key={index}>صف {error.row} — {error.projectNumber || "دون رقم مشروع"}: {error.error}</li>)}</ul>}
        </div>}
      </section>

      <section className="rounded-xl border bg-white p-5 space-y-3">
        <h2 className="font-bold">البحث عن المشروع وفريقه</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={projectNumber} onChange={event => setProjectNumber(event.target.value)} onKeyDown={event => { if (event.key === "Enter") void searchProject() }} placeholder="رقم المشروع" className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm" />
          <button onClick={() => void searchProject()} disabled={loadingTeam} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">{loadingTeam ? "جارٍ البحث..." : "بحث عن المشروع"}</button>
        </div>
        {teamError && <p className="text-sm text-rose-700">{teamError}</p>}
        {projectName && <div className="rounded-lg bg-blue-50 p-3 text-sm"><b>{projectNumber}</b> — {projectName}</div>}
        {projectName && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {roles.map(role => {
              const count = members.filter(member => member.role.roleCode === role.roleCode).length
              const guidance = role.recommendedMaximum ? `الموصى به ${role.recommendedMinimum}–${role.recommendedMaximum} ويمكن الزيادة حسب الحاجة` : role.recommendedMinimum ? `الحد الإرشادي الأدنى ${role.recommendedMinimum} دون حد أقصى` : "عدد مرن حسب حاجة المشروع"
              return <div key={role.id} className="rounded-lg border bg-slate-50 p-3"><p className="text-xs font-bold">{role.roleName}</p><p className="mt-1 text-lg font-black">{count} <span className="text-xs font-normal text-slate-500">عضو نشط</span></p><p className="text-[10px] text-slate-500">{guidance}</p></div>
            })}
          </div>
        )}
        {projectName && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-100"><tr><th className="p-2 text-right">الدور</th><th className="p-2 text-right">اسم العضو</th><th className="p-2 text-right">رمز الموظف</th><th className="p-2 text-right">الهاتف</th><th className="p-2 text-right">ربط الحساب</th></tr></thead>
              <tbody>
                {members.map(member => <tr key={member.id} className="border-b"><td className="p-2">{member.role.roleName}</td><td className="p-2 font-semibold">{member.fullName}</td><td className="p-2">{member.staffCode || "—"}</td><td className="p-2">{member.phone || "—"}</td><td className="p-2">{member.userId ? "مرتبط بحساب" : "لم يربط بحساب"}</td></tr>)}
                {!members.length && <tr><td colSpan={5} className="p-4 text-center text-slate-500">لا توجد عضويات فريق نشطة مسجلة لهذا المشروع حتى الآن.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-white p-5 space-y-3">
        <h2 className="font-bold">طلب صلاحيات الاستخدام</h2>
        <p className="text-xs text-slate-500">يُرسل الطلب للحساب المسجل دخوله، ويجب أن يكون مرتبطاً بعضوية نشطة في فريق المشروع.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {MODULES.map(module => <label key={module.code} className="flex items-center gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" checked={modules.includes(module.code)} onChange={event => setModules(current => event.target.checked ? [...current, module.code] : current.filter(item => item !== module.code))} />{module.label}</label>)}
        </div>
        <button onClick={() => void submitRequest()} disabled={saving || !projectName} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? "جارٍ الإرسال..." : "إرسال طلب الصلاحيات للاستقبال المركزي"}</button>
      </section>

      {canReview && (
        <section className="rounded-xl border bg-white p-5 space-y-3">
          <h2 className="font-bold">طلبات الصلاحيات بانتظار المراجعة المركزية</h2>
          <textarea value={reviewNote} onChange={event => setReviewNote(event.target.value)} rows={2} placeholder="ملاحظات المراجع أو سبب الرفض" className="w-full rounded-lg border p-3 text-sm" />
          {requests.map(item => <article key={item.id} className="rounded-lg border p-3 space-y-2">
            <div className="flex flex-wrap justify-between gap-2 text-sm"><b>{item.projectNumber} — {item.project.projectName}</b><span>{item.user.name} ({item.user.username})</span></div>
            <p className="text-xs text-slate-600">الوحدات: {Array.isArray(item.modules) ? item.modules.map(code => MODULES.find(module => module.code === code)?.label || code).join("، ") : "—"}</p>
            <div className="flex gap-2">
              <button onClick={() => void reviewRequest(item.id, "APPROVE")} disabled={Boolean(reviewingId)} className="rounded bg-emerald-700 px-4 py-2 text-xs font-bold text-white">اعتماد وتفعيل</button>
              <button onClick={() => void reviewRequest(item.id, "REJECT")} disabled={Boolean(reviewingId)} className="rounded bg-rose-700 px-4 py-2 text-xs font-bold text-white">رفض الطلب</button>
            </div>
          </article>)}
          {!requests.length && <p className="text-sm text-slate-500">لا توجد طلبات معلّقة حالياً.</p>}
        </section>
      )}
      {notice && <p role="status" className="rounded-lg border bg-slate-50 p-3 text-sm">{notice}</p>}
    </main>
  )
}
