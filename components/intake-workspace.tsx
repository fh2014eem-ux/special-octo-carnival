"use client"

import { useCallback, useEffect, useState } from "react"
import { RefreshCw, Inbox, CheckCircle2, RotateCcw, XCircle, Paperclip } from "lucide-react"
import { Button } from "@/components/ui/button"

type IntakeItem = {
  id: string
  submissionNumber: string
  module: string
  source: string
  sourceReference: string | null
  branch: string
  status: string
  payload: unknown
  receivedAt: string
  reviewNote: string | null
  rejectionReason: string | null
  targetRecordId?: string | null
  targetRecordType?: string | null
  attachments: Array<{ id: string; fileName: string; mimeType: string; fileSize: number }>
}

const moduleLabels: Record<string, string> = {
  OPERATIONS: "العمليات",
  FIELD_ADMINISTRATION: "الإدارة الميدانية",
  AWARENESS_REPORT: "التوعية الميدانية - تقارير التوعية",
  FIELD_AWARENESS: "التوعية الميدانية",
  BOX_OPENING_MINUTES: "محاضر فتح الصناديق",
  MONITORING: "المتابعة والتقييم",
  INVENTORY: "إدارة المخزون",
}
const sourceLabels: Record<string, string> = {
  WASIL: "تطبيق واصل",
  GOOGLE_FORMS: "نماذج Google",
  PUBLIC_WEBSITE: "الموقع الإلكتروني / رابط الشكاوى",
  TEAM: "فريق المشروع",
  OTHER: "قناة خارجية أخرى",
}
const statusLabels: Record<string, string> = {
  RECEIVED: "مستلمة",
  RETURNED_FOR_COMPLETION: "معادة للاستكمال",
  APPROVED_FOR_TRANSFER: "مقبولة - بانتظار الترحيل",
  REJECTED: "مرفوضة",
  TRANSFERRED: "مرحّلة",
}

export function IntakeWorkspace({ defaultModule = "ALL" }: { defaultModule?: string }) {
  const [items, setItems] = useState<IntakeItem[]>([])
  const [status, setStatus] = useState("RECEIVED")
  const [module, setModule] = useState(defaultModule)
  const [loading, setLoading] = useState(true)
  const [canReview, setCanReview] = useState(false)
  const [busyId, setBusyId] = useState("")
  const [expandedId, setExpandedId] = useState("")
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [payloadDrafts, setPayloadDrafts] = useState<Record<string, string>>({})
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const query = new URLSearchParams({
        status,
        ...(module === "FIELD_AWARENESS"
          ? { modules: "FIELD_ADMINISTRATION,AWARENESS_REPORT" }
          : module !== "ALL" ? { module } : {}),
      })
      const response = await fetch("/api/intake/submissions?" + query.toString(), { credentials: "same-origin", cache: "no-store" })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || "تعذر تحميل المدخلات.")
      const loaded = Array.isArray(body.items) ? body.items as IntakeItem[] : []
      setItems(loaded)
      setCanReview(body.canReview === true)
      setPayloadDrafts(current => ({ ...current, ...Object.fromEntries(loaded.map(item => [item.id, JSON.stringify(item.payload, null, 2)])) }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحميل صندوق الاستقبال.")
    } finally {
      setLoading(false)
    }
  }, [status, module])

  useEffect(() => { void load() }, [load])

  async function savePayload(item: IntakeItem) {
    let payload: unknown
    try {
      payload = JSON.parse(payloadDrafts[item.id] || "")
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("يجب أن تكون البيانات كائناً JSON.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "صيغة JSON غير صحيحة.")
      return
    }
    setBusyId(item.id)
    setError("")
    try {
      const response = await fetch("/api/intake/submissions/" + encodeURIComponent(item.id), {
        method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "UPDATE", payload }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || "تعذر حفظ التعديلات.")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حفظ التعديلات.")
    } finally {
      setBusyId("")
    }
  }

  async function transfer(item: IntakeItem) {
    setBusyId(item.id)
    setError("")
    try {
      const response = await fetch("/api/intake/submissions/" + encodeURIComponent(item.id) + "/transfer", { method: "POST", credentials: "same-origin" })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || "تعذر ترحيل المدخل.")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر ترحيل المدخل.")
    } finally {
      setBusyId("")
    }
  }

  async function decide(item: IntakeItem, action: "APPROVE" | "RETURN" | "REJECT") {
    const note = notes[item.id] || ""
    if (action === "RETURN" && !note.trim()) { setError("اكتب المطلوب استكماله قبل إعادة المدخل."); return }
    if (action === "REJECT" && !note.trim()) { setError("اكتب سبب الرفض قبل اعتماده."); return }
    setBusyId(item.id)
    setError("")
    try {
      const response = await fetch("/api/intake/submissions/" + encodeURIComponent(item.id), {
        method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: action === "RETURN" || action === "APPROVE" ? note : "", rejectionReason: action === "REJECT" ? note : "" }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || "تعذر تسجيل قرار المراجعة.")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تسجيل قرار المراجعة.")
    } finally {
      setBusyId("")
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><Inbox className="size-6 text-primary" /><h1 className="text-2xl font-bold">صفحات الاستقبال المركزية</h1></div>
          <p className="mt-1 text-sm text-muted-foreground">استقبال ومراجعة المدخلات الواردة من القنوات الخارجية حسب الفرع والمحور.</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="ml-2 size-4" /> تحديث</Button>
      </div>

      <div className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-2">
        <label className="space-y-1 text-sm"><span className="font-semibold">المحور</span>
          <select className="w-full rounded-lg border bg-background p-2" value={module} onChange={event => setModule(event.target.value)}>
            <option value="ALL">جميع المحاور</option>
            {Object.entries(moduleLabels).filter(([key]) => key !== "FIELD_AWARENESS").map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm"><span className="font-semibold">حالة الاستقبال</span>
          <select className="w-full rounded-lg border bg-background p-2" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="RECEIVED">مدخلات جديدة مستلمة</option>
            <option value="RETURNED_FOR_COMPLETION">معادة للاستكمال</option>
            <option value="APPROVED_FOR_TRANSFER">مقبولة بانتظار الترحيل</option>
            <option value="REJECTED">مرفوضة</option>
            <option value="ALL">جميع الحالات</option>
          </select>
        </label>
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {loading ? <div className="rounded-xl border p-10 text-center text-muted-foreground">جارٍ تحميل صندوق الاستقبال...</div> :
        items.length === 0 ? <div className="rounded-xl border p-10 text-center text-muted-foreground">لا توجد مدخلات في هذا التصنيف حالياً.</div> :
        <div className="space-y-3">
          {items.map(item => {
            const payload = item.payload && typeof item.payload === "object" ? item.payload as Record<string, unknown> : {}
            const canDecide = ["RECEIVED", "RETURNED_FOR_COMPLETION"].includes(item.status)
            const canTransfer = item.status === "APPROVED_FOR_TRANSFER"
            return (
              <section key={item.id} className="overflow-hidden rounded-xl border bg-card">
                <button type="button" onClick={() => setExpandedId(expandedId === item.id ? "" : item.id)} className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-right hover:bg-muted/40">
                  <div className="min-w-0">
                    <p className="font-bold">{item.submissionNumber} · {moduleLabels[item.module] || item.module}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{sourceLabels[item.source] || item.source} · {item.branch} · {new Date(item.receivedAt).toLocaleString("ar-YE")}</p>
                    <p className="mt-1 text-sm">{String(payload.subject || payload.title || payload.projectName || payload.name || "مدخل وارد")}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{statusLabels[item.status] || item.status}</span>
                </button>
                {expandedId === item.id && (
                  <div className="space-y-4 border-t p-4">
                    <div className="grid gap-2 text-sm sm:grid-cols-2">
                      <p><span className="font-semibold">القناة:</span> {sourceLabels[item.source] || item.source}</p>
                      <p><span className="font-semibold">مرجع المصدر:</span> {item.sourceReference || "—"}</p>
                      <p><span className="font-semibold">الفرع:</span> {item.branch}</p>
                      <p><span className="font-semibold">الحالة:</span> {statusLabels[item.status] || item.status}</p>
                    </div>
                    <div><h3 className="mb-2 font-semibold">بيانات الإرسال (قابلة للتعديل)</h3><textarea dir="ltr" spellCheck={false} rows={12} value={payloadDrafts[item.id] ?? JSON.stringify(item.payload, null, 2)} onChange={event => setPayloadDrafts(current => ({ ...current, [item.id]: event.target.value }))} className="w-full rounded-lg border bg-muted p-3 font-mono text-xs leading-6" /><Button className="mt-2" size="sm" variant="outline" disabled={busyId === item.id || !canDecide} onClick={() => void savePayload(item)}>حفظ تعديل البيانات</Button></div>
                    {item.attachments.length > 0 && <div><h3 className="mb-2 font-semibold">المرفقات</h3><div className="flex flex-wrap gap-2">{item.attachments.map(file => <a key={file.id} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-primary hover:bg-muted" href={`/api/intake/submissions/${encodeURIComponent(item.id)}/attachments/${encodeURIComponent(file.id)}`}><Paperclip className="size-4" />{file.fileName} ({(file.fileSize / 1024).toFixed(0)} KB)</a>)}</div></div>}
                    {item.status === "TRANSFERRED" && item.targetRecordId && <p className="rounded-lg bg-emerald-50 p-3 text-sm">تم الترحيل إلى السجل التشغيلي: {item.targetRecordType || "سجل المحور"} · المعرف: {item.targetRecordId}</p>}
                    {item.reviewNote && <p className="rounded-lg bg-amber-50 p-3 text-sm">ملاحظة المراجعة: {item.reviewNote}</p>}
                    {item.rejectionReason && <p className="rounded-lg bg-red-50 p-3 text-sm">سبب الرفض: {item.rejectionReason}</p>}
                    {canTransfer && canReview && <div className="border-t pt-3"><p className="mb-2 text-sm text-amber-700">تم اعتماد المدخل. نفّذ الترحيل لإنشاء السجل التشغيلي في المحور المحدد.</p><Button disabled={busyId === item.id} onClick={() => void transfer(item)}><CheckCircle2 className="ml-2 size-4" /> ترحيل إلى {moduleLabels[item.module] || item.module}</Button></div>}
                    {canDecide && <div className="space-y-3 border-t pt-3">
                      <label className="block space-y-1 text-sm"><span className="font-semibold">{status === "RECEIVED" ? "ملاحظات المراجعة / متطلبات الاستكمال / سبب الرفض" : "متطلبات الاستكمال أو سبب الرفض"}</span><textarea rows={3} value={notes[item.id] || ""} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} className="w-full rounded-lg border bg-background p-2" placeholder="اكتب ملاحظات واضحة..." /></label>
                      {canReview && <div className="flex flex-wrap gap-2">
                        <Button disabled={busyId === item.id} onClick={() => void decide(item, "APPROVE")}><CheckCircle2 className="ml-2 size-4" /> قبول للمراجعة النهائية والترحيل</Button>
                        <Button variant="outline" disabled={busyId === item.id} onClick={() => void decide(item, "RETURN")}><RotateCcw className="ml-2 size-4" /> إعادة للاستكمال</Button>
                        <Button variant="destructive" disabled={busyId === item.id} onClick={() => void decide(item, "REJECT")}><XCircle className="ml-2 size-4" /> رفض مع السبب</Button>
                      </div>}
                    </div>}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      }
    </div>
  )
}
