"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

type Row = { name: string; phone: string; gender: string; village: string; altPhone: string; email: string; files: File[] }
type Project = { id: string; name: string; officer?: string; sector?: string; unit?: string; funder?: string }

const emptyRow = (): Row => ({ name: "", phone: "", gender: "", village: "", altPhone: "", email: "", files: [] })
const channels = ["مواقع التواصل الاجتماعي", "صناديق الشكاوى", "رابط الشكاوى", "مركز الاتصال", "الرسائل النصية", "البريد الإلكتروني", "الموقع الالكتروني", "الحضور الشخصي", "الفاكس", "تطبيق الهاتف", "أخرى"]
const capacities = ["مستفيد", "استشاري", "أخرى", "مورد", "مقاول", "مثقفة"]

export default function BulkOperationsPage() {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [type, setType] = useState("شكوى")
  const [channel, setChannel] = useState("")
  const [capacity, setCapacity] = useState("مستفيد")
  const [province, setProvince] = useState("")
  const [directorate, setDirectorate] = useState("")
  const [isolation, setIsolation] = useState("")
  const [directorates, setDirectorates] = useState<string[]>([])
  const [isolations, setIsolations] = useState<string[]>([])
  const [villages, setVillages] = useState<string[]>([])
  const [governorates, setGovernorates] = useState<string[]>([])
  const [subject, setSubject] = useState("")
  const [description, setDescription] = useState("")
  const [projectSearch, setProjectSearch] = useState("")
  const [projects, setProjects] = useState<Project[]>([])
  const [projectNo, setProjectNo] = useState("")
  const [projectName, setProjectName] = useState("")
  const [minuteId, setMinuteId] = useState("")
  const [mainClass, setMainClass] = useState("مالية")
  const [subClass, setSubClass] = useState("")
  const [subClass2, setSubClass2] = useState("")
  const [sensitivity, setSensitivity] = useState("منخفضة الحساسية")
  const [priority, setPriority] = useState("عادية (افتراضي)")
  const [internalReply, setInternalReply] = useState("")
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow()])

  const attachmentCount = useMemo(() => rows.reduce((sum, row) => sum + row.files.length, 0), [rows])
  const totalSize = useMemo(() => rows.reduce((sum, row) => sum + row.files.reduce((n, file) => n + file.size, 0), 0), [rows])

  useEffect(() => {
    fetch("/api/reference-data?kind=branch-context", { credentials: "same-origin", cache: "no-store" })
      .then(async r => { const p = await r.json(); if (!r.ok) throw new Error(p.error || "تعذر تحميل نطاق الفرع"); return p })
      .then(p => { setGovernorates(p.governorates || []); setProvince(p.defaultGovernorate || (p.governorates?.length === 1 ? p.governorates[0] : "")) })
      .catch(e => toast.error(e instanceof Error ? e.message : "تعذر تحميل نطاق الفرع"))
  }, [])

  useEffect(() => {
    if (!province) { setDirectorates([]); return }
    fetch("/api/reference-data?kind=locations&level=directorates&governorate=" + encodeURIComponent(province), { credentials: "same-origin", cache: "no-store" })
      .then(async r => { const p = await r.json(); if (!r.ok) throw new Error(p.error || "تعذر تحميل المديريات"); return p })
      .then(p => setDirectorates(p.items || []))
      .catch(e => toast.error(e instanceof Error ? e.message : "تعذر تحميل المديريات"))
  }, [province])

  useEffect(() => {
    if (!province || !directorate) { setIsolations([]); return }
    fetch("/api/reference-data?kind=locations&level=subDistricts&governorate=" + encodeURIComponent(province) + "&directorate=" + encodeURIComponent(directorate), { credentials: "same-origin", cache: "no-store" })
      .then(async r => { const p = await r.json(); if (!r.ok) throw new Error(p.error || "تعذر تحميل العزل"); return p })
      .then(p => setIsolations(p.items || []))
      .catch(e => toast.error(e instanceof Error ? e.message : "تعذر تحميل العزل"))
  }, [province, directorate])

  useEffect(() => {
    if (!province || !directorate || !isolation) { setVillages([]); return }
    fetch("/api/reference-data?kind=locations&level=villages&governorate=" + encodeURIComponent(province) + "&directorate=" + encodeURIComponent(directorate) + "&subDistrict=" + encodeURIComponent(isolation), { credentials: "same-origin", cache: "no-store" })
      .then(async r => { const p = await r.json(); if (!r.ok) throw new Error(p.error || "تعذر تحميل القرى"); return p })
      .then(p => setVillages(p.items || []))
      .catch(e => toast.error(e instanceof Error ? e.message : "تعذر تحميل القرى"))
  }, [province, directorate, isolation])

  useEffect(() => {
    if (projectSearch.trim().length < 2) { setProjects([]); return }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch("/api/reference-data?kind=projects&number=" + encodeURIComponent(projectSearch) + "&name=" + encodeURIComponent(projectSearch), { credentials: "same-origin", cache: "no-store", signal: controller.signal })
        .then(async r => { const p = await r.json(); if (!r.ok) throw new Error(p.error || "تعذر البحث عن المشاريع"); return p })
        .then(p => setProjects(p.items || []))
        .catch(e => { if (e instanceof Error && e.name !== "AbortError") toast.error(e.message) })
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [projectSearch])

  const updateRow = (index: number, patch: Partial<Row>) => setRows(current => current.map((row, i) => i === index ? { ...row, ...patch } : row))
  const addRow = () => {
    if (rows.length >= 25) { toast.error("الحد الأقصى 25 عملية في الدفعة الواحدة."); return }
    setRows(current => [...current, emptyRow()])
  }
  const removeRow = (index: number) => {
    if (rows.length <= 2) { toast.error("يجب أن تحتوي الدفعة على عمليتين على الأقل."); return }
    setRows(current => current.filter((_, i) => i !== index))
  }
  const setFiles = (index: number, files: FileList | null) => {
    const selected = Array.from(files || [])
    const otherCount = attachmentCount - rows[index].files.length
    if (otherCount + selected.length > 10) { toast.error("الحد الأقصى لمرفقات الدفعة كاملة هو 10 ملفات."); return }
    if (selected.some(file => !["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size > 8 * 1024 * 1024)) {
      toast.error("المسموح PDF أو JPG أو PNG وبحد أقصى 8 ميجابايت للملف."); return
    }
    const nextTotal = totalSize - rows[index].files.reduce((n, file) => n + file.size, 0) + selected.reduce((n, file) => n + file.size, 0)
    if (nextTotal > 20 * 1024 * 1024) { toast.error("إجمالي حجم المرفقات لا يتجاوز 20 ميجابايت."); return }
    updateRow(index, { files: selected })
  }

  const submit = async () => {
    if (saving) return
    if (!type || !channel || !province || !directorate || !isolation || !subject.trim() || description.trim().length < 10 || !projectNo) {
      toast.error("أكمل البيانات المشتركة المطلوبة وحدد مشروعاً معتمداً."); return
    }
    if (channel === "صناديق الشكاوى" && !minuteId.trim()) { toast.error("رقم محضر فتح الصندوق إلزامي لهذه القناة."); return }
    if (rows.some(row => row.name.trim().length < 2 || !/^\d{9}$/.test(row.phone.trim()) || !row.gender || !row.village)) {
      toast.error("أكمل الاسم والهاتف والجنس والقرية/الحي لكل عملية، والهاتف 9 أرقام."); return
    }
    if (attachmentCount > 10 || totalSize > 20 * 1024 * 1024) { toast.error("تحقق من عدد المرفقات وحجمها."); return }

    setSaving(true)
    try {
      const form = new FormData()
      form.append("common", JSON.stringify({
        type, operationNature: "جديدة", channel, capacity, province, directorate, isolation,
        subject, description, mainClass, subClass, subClass2, sensitivity, priority,
        projectNo, projectName, minuteId, internalReply,
        referredTo: "", finalClosingText: "", closingChannel: "", replyMessage: "",
        finalEvaluation: "", requiresAnalysis: "نعم", status: "جديدة",
      }))
      form.append("items", JSON.stringify(rows.map(({ files, ...item }) => item)))
      rows.forEach((row, index) => row.files.forEach(file => form.append("item_" + index + "_attachments", file, file.name)))
      const response = await fetch("/api/operations/bulk", { method: "POST", body: form, credentials: "same-origin" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        const partial = Array.isArray(result.created) && result.created.length > 0
        throw new Error((result.error || "تعذر حفظ الدفعة.") + (partial ? " تم حفظ " + result.created.length + " عملية قبل حدوث الخطأ؛ راجع السجل قبل إعادة المحاولة." : ""))
      }
      if (Array.isArray(result.warnings) && result.warnings.length) {
        for (const warning of result.warnings) toast.warning(warning, { duration: 9000 })
      }
      toast.success("تم حفظ " + result.count + " عملية مستقلة في الدفعة الجماعية، مع ربط " + result.attachmentCount + " مرفقاً.")
      router.push("/operations")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ الإدخال الجماعي.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <main dir="rtl" className="mx-auto max-w-6xl space-y-5 p-5 text-right">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5 shadow-sm">
        <div>
          <h1 className="text-xl font-black text-slate-900">الإدخال الجماعي للعمليات</h1>
          <p className="mt-1 text-xs text-slate-500">بيانات مشتركة للدفعة، وبيانات شخصية وموقع ومرفقات مستقلة لكل عملية.</p>
        </div>
        <a href="/operations" className="rounded-lg border px-4 py-2 text-xs font-bold">العودة إلى سجل العمليات</a>
      </header>

      <section className="space-y-4 rounded-xl border bg-white p-5">
        <h2 className="font-bold text-blue-900">أولاً: البيانات المشتركة</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="text-xs font-semibold">نوع العملية *
            <select value={type} onChange={e => setType(e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2">
              {["شكوى", "بلاغ", "استعلام", "طلب", "مقترح", "إطراء"].map(x => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold">قناة الاستقبال *
            <select value={channel} onChange={e => setChannel(e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2">
              <option value="">اختر القناة</option>{channels.map(x => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold">صفة مقدمي العمليات
            <select value={capacity} onChange={e => setCapacity(e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2">
              {capacities.map(x => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold">المحافظة *
            <select value={province} onChange={e => { setProvince(e.target.value); setDirectorate(""); setIsolation(""); }} className="mt-1 w-full rounded-lg border bg-white p-2">
              <option value="">اختر المحافظة</option>{governorates.map(x => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold">المديرية *
            <select value={directorate} onChange={e => { setDirectorate(e.target.value); setIsolation(""); }} className="mt-1 w-full rounded-lg border bg-white p-2">
              <option value="">اختر المديرية</option>{directorates.map(x => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold">العزلة *
            <select value={isolation} onChange={e => setIsolation(e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2">
              <option value="">اختر العزلة</option>{isolations.map(x => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold md:col-span-2">المشروع المعتمد *
            <input value={projectSearch} onChange={e => setProjectSearch(e.target.value)} placeholder="ابحث برقم المشروع أو اسمه" className="mt-1 w-full rounded-lg border p-2" />
            {projects.length > 0 && <div className="mt-1 max-h-36 overflow-auto rounded-lg border bg-white">{projects.map(project => <button type="button" key={project.id} onClick={() => { setProjectNo(project.id); setProjectName(project.name); setProjectSearch(project.id + " - " + project.name); setProjects([]) }} className="block w-full border-b p-2 text-right hover:bg-blue-50"><b>{project.id}</b> — {project.name}</button>)}</div>}
            {projectNo && <span className="mt-1 block text-emerald-700">المشروع المختار: {projectNo} — {projectName}</span>}
          </label>
          {channel === "صناديق الشكاوى" && <label className="text-xs font-semibold">رقم محضر فتح الصندوق *
            <input value={minuteId} onChange={e => setMinuteId(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
          </label>}
          <label className="text-xs font-semibold">التصنيف الرئيسي
            <input value={mainClass} onChange={e => setMainClass(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
          </label>
          <label className="text-xs font-semibold">التصنيف الفرعي
            <input value={subClass} onChange={e => setSubClass(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
          </label>
          <label className="text-xs font-semibold">التصنيف الفرعي الثاني
            <input value={subClass2} onChange={e => setSubClass2(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
          </label>
          <label className="text-xs font-semibold md:col-span-3">موضوع العملية المشترك *
            <input value={subject} onChange={e => setSubject(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
          </label>
          <label className="text-xs font-semibold md:col-span-3">وصف العملية المشترك *
            <textarea rows={3} value={description} onChange={e => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
          </label>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="font-bold text-blue-900">ثانياً: العمليات الفردية ضمن الدفعة</h2><p className="mt-1 text-xs text-slate-500">كل صف سيُحفظ كعملية مستقلة برقم مستقل.</p></div>
          <button type="button" onClick={addRow} className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white">+ إضافة عملية أخرى</button>
        </div>
        {rows.map((row, index) => (
          <article key={index} className="space-y-3 rounded-xl border bg-slate-50 p-4">
            <div className="flex items-center justify-between"><h3 className="font-bold">العملية رقم {index + 1}</h3><button type="button" onClick={() => removeRow(index)} className="text-xs font-semibold text-red-700">حذف الصف</button></div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <label className="text-xs font-semibold">اسم مقدم العملية *
                <input value={row.name} onChange={e => updateRow(index, { name: e.target.value })} className="mt-1 w-full rounded-lg border p-2" />
              </label>
              <label className="text-xs font-semibold">رقم الهاتف (9 أرقام) *
                <input inputMode="numeric" maxLength={9} value={row.phone} onChange={e => updateRow(index, { phone: e.target.value.replace(/\D/g, "").slice(0, 9) })} className="mt-1 w-full rounded-lg border p-2" />
              </label>
              <label className="text-xs font-semibold">الجنس *
                <select value={row.gender} onChange={e => updateRow(index, { gender: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2"><option value="">اختر</option><option>ذكر</option><option>أنثى</option></select>
              </label>
              <label className="text-xs font-semibold">القرية / الحي *
                <select value={row.village} onChange={e => updateRow(index, { village: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2"><option value="">اختر القرية/الحي</option>{villages.map(x => <option key={x}>{x}</option>)}</select>
              </label>
              <label className="text-xs font-semibold">هاتف إضافي
                <input value={row.altPhone} onChange={e => updateRow(index, { altPhone: e.target.value })} className="mt-1 w-full rounded-lg border p-2" />
              </label>
              <label className="text-xs font-semibold">البريد الإلكتروني
                <input type="email" value={row.email} onChange={e => updateRow(index, { email: e.target.value })} className="mt-1 w-full rounded-lg border p-2" />
              </label>
              <label className="text-xs font-semibold md:col-span-3">مرفقات هذه العملية (PDF / JPG / PNG)
                <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={e => setFiles(index, e.target.files)} className="mt-1 block w-full rounded-lg border bg-white p-2" />
                <span className="mt-1 block font-normal text-slate-500">{row.files.length} ملف مرفق لهذه العملية.</span>
              </label>
            </div>
          </article>
        ))}
        <div className="flex flex-wrap justify-between gap-3 border-t pt-4 text-xs">
          <div className="font-semibold text-slate-600">عدد العمليات: {rows.length} / 25 — المرفقات: {attachmentCount} / 10 — الحجم: {(totalSize / 1024 / 1024).toFixed(2)} / 20 MB</div>
          <button type="button" disabled={saving} onClick={submit} className="rounded-lg bg-emerald-600 px-6 py-3 font-bold text-white disabled:opacity-50">{saving ? "جارٍ حفظ الدفعة..." : "حفظ جميع العمليات الجماعية"}</button>
        </div>
      </section>
    </main>
  )
}
