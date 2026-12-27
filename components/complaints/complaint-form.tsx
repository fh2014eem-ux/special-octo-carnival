"use client"

import { useEffect, useState } from "react"
import { CheckCircle2, Loader2 } from "lucide-react"
import { BRANCHES } from "@/lib/data/constants"
import { CATEGORIES } from "@/lib/data/constants"
import { PRIORITY_LABELS, PRIORITY_ORDER } from "@/lib/types"
import { PageHeader } from "@/components/page-header"

const fieldCls = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
type ProjectOption = { id: string; name: string }

export function ComplaintForm() {
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [governorates, setGovernorates] = useState<string[]>([])
  const [directorates, setDirectorates] = useState<string[]>([])
  const [subDistricts, setSubDistricts] = useState<string[]>([])
  const [villages, setVillages] = useState<string[]>([])
  const [projects, setProjects] = useState<ProjectOption[]>([])
  const [projectQuery, setProjectQuery] = useState("")
  const [attachment, setAttachment] = useState<File | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState("")

  const [form, setForm] = useState({
    type: "شكوى",
    category: CATEGORIES[0] || "",
    priority: "MEDIUM",
    title: "",
    description: "",
    citizenName: "",
    gender: "",
    capacity: "مستفيد",
    citizenPhone: "",
    citizenEmail: "",
    governorate: "",
    directorate: "",
    subDistrict: "",
    village: "",
    projectNumber: "",
  })

  const selectedProject = projects.find(item => item.id === form.projectNumber)
  const selectedBranch = Object.values(BRANCHES).find(item => item.key !== "General" && item.provinces.includes(form.governorate))

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/public/reference-data?kind=governorates", { cache: "force-cache", signal: controller.signal })
      .then(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || "تعذر تحميل المحافظات.")
        setGovernorates(Array.isArray(body.items) ? body.items : [])
      })
      .catch(error => { if (error instanceof Error && error.name !== "AbortError") setErrors(current => ({ ...current, _reference: error.message })) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!form.governorate) { setDirectorates([]); return }
    const controller = new AbortController()
    fetch("/api/public/reference-data?kind=locations&level=directorates&governorate=" + encodeURIComponent(form.governorate), { cache: "force-cache", signal: controller.signal })
      .then(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || "تعذر تحميل المديريات.")
        setDirectorates(Array.isArray(body.items) ? body.items : [])
      })
      .catch(error => { if (error instanceof Error && error.name !== "AbortError") setErrors(current => ({ ...current, _reference: error.message })) })
    return () => controller.abort()
  }, [form.governorate])

  useEffect(() => {
    if (!form.governorate || !form.directorate) { setSubDistricts([]); return }
    const controller = new AbortController()
    const query = new URLSearchParams({ kind: "locations", level: "subDistricts", governorate: form.governorate, directorate: form.directorate })
    fetch("/api/public/reference-data?" + query.toString(), { cache: "force-cache", signal: controller.signal })
      .then(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || "تعذر تحميل العزل.")
        setSubDistricts(Array.isArray(body.items) ? body.items : [])
      })
      .catch(error => { if (error instanceof Error && error.name !== "AbortError") setErrors(current => ({ ...current, _reference: error.message })) })
    return () => controller.abort()
  }, [form.governorate, form.directorate])

  useEffect(() => {
    if (!form.governorate || !form.directorate || !form.subDistrict) { setVillages([]); return }
    const controller = new AbortController()
    const query = new URLSearchParams({ kind: "locations", level: "villages", governorate: form.governorate, directorate: form.directorate, subDistrict: form.subDistrict })
    fetch("/api/public/reference-data?" + query.toString(), { cache: "force-cache", signal: controller.signal })
      .then(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || "تعذر تحميل القرى.")
        setVillages(Array.isArray(body.items) ? body.items : [])
      })
      .catch(error => { if (error instanceof Error && error.name !== "AbortError") setErrors(current => ({ ...current, _reference: error.message })) })
    return () => controller.abort()
  }, [form.governorate, form.directorate, form.subDistrict])

  useEffect(() => {
    const query = projectQuery.trim()
    if (query.length < 2 || !form.governorate) { setProjects([]); return }
    const controller = new AbortController()
    const params = new URLSearchParams({ kind: "projects", governorate: form.governorate })
    if (/^[\d-]+$/.test(query)) params.set("number", query)
    else params.set("name", query)
    const timer = window.setTimeout(() => {
      fetch("/api/public/reference-data?" + params.toString(), { cache: "no-store", signal: controller.signal })
        .then(async response => {
          const body = await response.json()
          if (!response.ok) throw new Error(body.error || "تعذر البحث عن المشروع.")
          setProjects(Array.isArray(body.items) ? body.items as ProjectOption[] : [])
        })
        .catch(error => { if (error instanceof Error && error.name !== "AbortError") setErrors(current => ({ ...current, _reference: error.message })) })
    }, 250)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [projectQuery, form.governorate])

  function update(key: keyof typeof form, value: string) {
    setForm(previous => {
      const next = { ...previous, [key]: value }
      if (key === "governorate") Object.assign(next, { directorate: "", subDistrict: "", village: "", projectNumber: "" })
      if (key === "directorate") Object.assign(next, { subDistrict: "", village: "" })
      if (key === "subDistrict") Object.assign(next, { village: "" })
      return next
    })
    if (key === "governorate") { setProjectQuery(""); setProjects([]) }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (form.title.trim().length < 3) nextErrors.title = "موضوع الشكوى مطلوب."
    if (form.description.trim().length < 10) nextErrors.description = "وصف الشكوى يجب ألا يقل عن 10 أحرف."
    if (form.citizenName.trim().length < 2) nextErrors.citizenName = "اسم مقدم الشكوى مطلوب."
    if (!/^\d{9}$/.test(form.citizenPhone.trim())) nextErrors.citizenPhone = "رقم الهاتف يجب أن يتكون من 9 أرقام."
    if (!form.gender) nextErrors.gender = "يرجى تحديد الجنس."
    if (!form.governorate || !form.directorate || !form.subDistrict || !form.village) nextErrors.location = "يرجى استكمال المحافظة والمديرية والعزلة والقرية/الحي."
    if (!form.projectNumber || !selectedProject) nextErrors.projectNumber = "اختر مشروعاً معتمداً من نتائج البحث."
    if (!attachment) nextErrors.attachment = "مرفق الشكوى إلزامي."
    else if (attachment.size > 4 * 1024 * 1024 || !["application/pdf", "image/jpeg", "image/png"].includes(attachment.type)) nextErrors.attachment = "المرفق يجب أن يكون PDF أو JPG أو PNG وبحد أقصى 4 ميجابايت."
    if (!selectedBranch) nextErrors.governorate = "تعذر تحديد فرع الاستقبال للمحافظة."
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      const key = idempotencyKey || "PUBLIC-WEB:" + window.crypto.randomUUID()
      setIdempotencyKey(key)
      const payload = {
        module: "OPERATIONS",
        source: "PUBLIC_WEBSITE",
        sourceReference: key,
        branch: selectedBranch!.key,
        type: form.type,
        operationNature: "جديدة",
        channel: "رابط الشكاوى",
        name: form.citizenName.trim(),
        applicantName: form.citizenName.trim(),
        gender: form.gender,
        capacity: form.capacity,
        phone: form.citizenPhone.trim(),
        email: form.citizenEmail.trim(),
        governorate: form.governorate,
        province: form.governorate,
        directorate: form.directorate,
        subDistrict: form.subDistrict,
        isolation: form.subDistrict,
        village: form.village,
        villageOrNeighborhood: form.village,
        projectNumber: form.projectNumber,
        projectNo: form.projectNumber,
        projectName: selectedProject!.name,
        subject: form.title.trim(),
        description: form.description.trim(),
        publicCategory: form.category,
        priority: form.priority,
      }
      const data = new FormData()
      data.append("payload", JSON.stringify(payload))
      data.append("attachments", attachment!)
      const response = await fetch("/api/public/complaints", {
        method: "POST",
        body: data,
        headers: { "Idempotency-Key": key },
        credentials: "same-origin",
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "تعذر إرسال الشكوى.")
      const number = result.item?.submissionNumber
      if (!number) throw new Error("لم يؤكد الخادم رقم الاستلام؛ تحقق من مركز الاستقبال قبل إعادة الإرسال.")
      setSuccess(number)
    } catch (error) {
      setErrors({ _global: error instanceof Error ? error.message : "تعذر إرسال الشكوى." })
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-8 text-center" dir="rtl">
        <CheckCircle2 className="mx-auto size-12 text-chart-3" />
        <h2 className="mt-4 text-xl font-bold text-foreground">تم استلام طلبك بنجاح</h2>
        <p className="mt-2 text-sm text-muted-foreground">رقم الاستلام المرجعي:</p>
        <p className="mt-1 font-mono text-lg font-bold text-foreground">{success}</p>
        <p className="mt-3 text-sm text-muted-foreground">تم إرسال الطلب إلى مركز الاستقبال لمراجعته والتحقق من بياناته ومرفقاته قبل ترحيله إلى سجل العمليات. هذا الرقم يثبت الاستلام ولا يعني اعتماد الشكوى أو إغلاقها.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl" dir="rtl">
      <PageHeader title="تسجيل شكوى أو بلاغ" description="أرسل طلبك إلى مركز الاستقبال المركزي. ستتم مراجعته والتحقق من بياناته ومرفقاته قبل ترحيله إلى سجل العمليات." />
      <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-border bg-card p-6">
        {errors._global && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{errors._global}</p>}
        {errors._reference && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{errors._reference}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="نوع الطلب" error={errors.type} required>
            <select className={fieldCls} value={form.type} onChange={event => update("type", event.target.value)}>
              <option value="شكوى">شكوى</option><option value="بلاغ">بلاغ</option>
            </select>
          </Field>
          <Field label="الفئة (للاسترشاد)" error={errors.category}>
            <select className={fieldCls} value={form.category} onChange={event => update("category", event.target.value)}>
              {CATEGORIES.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </Field>
          <Field label="الأولوية التقديرية">
            <select className={fieldCls} value={form.priority} onChange={event => update("priority", event.target.value)}>
              {PRIORITY_ORDER.map(item => <option key={item} value={item}>{PRIORITY_LABELS[item]}</option>)}
            </select>
          </Field>
        </div>

        <Field label="موضوع الشكوى / البلاغ" error={errors.title} required>
          <input className={fieldCls} value={form.title} onChange={event => update("title", event.target.value)} placeholder="اكتب موضوعاً مختصراً وواضحاً" />
        </Field>
        <Field label="تفاصيل الشكوى / البلاغ" error={errors.description} required>
          <textarea className="min-h-32 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring" value={form.description} onChange={event => update("description", event.target.value)} placeholder="اشرح تفاصيل الطلب والوقائع ذات الصلة..." />
        </Field>

        <div className="border-t border-border pt-4">
          <h3 className="mb-3 text-sm font-semibold">بيانات المشروع والموقع</h3>
          <Field label="المحافظة" error={errors.governorate || errors.location} required>
            <select className={fieldCls} value={form.governorate} onChange={event => update("governorate", event.target.value)}>
              <option value="">اختر المحافظة</option>{governorates.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </Field>
          {selectedBranch && <p className="mt-2 text-xs text-muted-foreground">فرع الاستقبال المحدد تلقائياً حسب المحافظة: <strong>{selectedBranch.name}</strong></p>}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="المديرية" required>
              <select className={fieldCls} value={form.directorate} disabled={!form.governorate} onChange={event => update("directorate", event.target.value)}>
                <option value="">اختر المديرية</option>{directorates.map(item => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
            <Field label="العزلة" required>
              <select className={fieldCls} value={form.subDistrict} disabled={!form.directorate} onChange={event => update("subDistrict", event.target.value)}>
                <option value="">اختر العزلة</option>{subDistricts.map(item => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
          </div>
          <div className="mt-4">
            <Field label="القرية / الحي" required>
              <select className={fieldCls} value={form.village} disabled={!form.subDistrict} onChange={event => update("village", event.target.value)}>
                <option value="">اختر القرية / الحي</option>{villages.map(item => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
          </div>
          <div className="mt-4">
            <Field label="المشروع (ابحث برقم المشروع أو اسمه)" error={errors.projectNumber} required>
              <input className={fieldCls} value={projectQuery} onChange={event => { setProjectQuery(event.target.value); update("projectNumber", "") }} placeholder="اكتب رقم المشروع أو اسمه بعد اختيار المحافظة" />
              <select className={fieldCls + " mt-2"} value={form.projectNumber} disabled={projects.length === 0} onChange={event => update("projectNumber", event.target.value)}>
                <option value="">اختر المشروع المطابق</option>{projects.map(item => <option key={item.id} value={item.id}>{item.id} — {item.name}</option>)}
              </select>
            </Field>
          </div>
        </div>

        <div className="border-t border-border pt-4">
          <h3 className="mb-3 text-sm font-semibold">بيانات مقدم الطلب</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="الاسم الكامل" error={errors.citizenName} required>
              <input className={fieldCls} value={form.citizenName} onChange={event => update("citizenName", event.target.value)} />
            </Field>
            <Field label="الجنس" error={errors.gender} required>
              <select className={fieldCls} value={form.gender} onChange={event => update("gender", event.target.value)}>
                <option value="">اختر</option><option value="ذكر">ذكر</option><option value="أنثى">أنثى</option>
              </select>
            </Field>
            <Field label="رقم الهاتف (9 أرقام)" error={errors.citizenPhone} required>
              <input className={fieldCls} dir="ltr" inputMode="numeric" maxLength={9} value={form.citizenPhone} onChange={event => update("citizenPhone", event.target.value.replace(/\D/g, "").slice(0, 9))} placeholder="7XXXXXXXX" />
            </Field>
            <Field label="البريد الإلكتروني (اختياري)">
              <input type="email" className={fieldCls} dir="ltr" value={form.citizenEmail} onChange={event => update("citizenEmail", event.target.value)} placeholder="name@example.com" />
            </Field>
          </div>
        </div>

        <div className="border-t border-border pt-4">
          <Field label="مرفق الشكوى / البلاغ" error={errors.attachment} required>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={event => setAttachment(event.target.files?.[0] || null)} className="block w-full text-sm" />
            <span className="mt-1 block text-xs text-muted-foreground">مرفق إلزامي بصيغة PDF أو JPG أو PNG، بحد أقصى 4 ميجابايت.</span>
            {attachment && <span className="mt-1 block text-xs">{attachment.name}</span>}
          </Field>
        </div>

        <button type="submit" disabled={submitting} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60 sm:w-auto">
          {submitting && <Loader2 className="size-4 animate-spin" />}
          {submitting ? "جارٍ إرسال الطلب..." : "إرسال إلى مركز الاستقبال"}
        </button>
      </form>
    </div>
  )
}

function Field({ label, error, required, children }: { label: string; error?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-foreground">{label}{required && <span className="text-destructive"> *</span>}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-destructive">{error}</span>}
    </label>
  )
}
