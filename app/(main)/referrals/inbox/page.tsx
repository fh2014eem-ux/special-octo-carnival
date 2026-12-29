"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

type Referral = {
  id: string; operationId: string; referralNumber: number; referredAt: string; dueAt: string | null
  referredByName: string; referredTo: string; reason: string; status: string
  responseSummary: string | null; decision: string | null; responseNotes: string | null
  respondedAt: string | null
  operation: { operationNumber: string; subject: string; projectNumber: string | null; projectName: string | null; branch: string }
  attachments: { id: string; fileName: string; mimeType: string; fileSize: number }[]
}
const dateLabel = (v: string | null) => v ? new Date(v).toLocaleDateString("ar-YE") : "—"

export default function ReferralInboxPage() {
  const [items, setItems] = useState<Referral[]>([])
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState<Record<string, { summary: string; decision: string; notes: string }>>({})
  const load = useCallback(async () => {
    const r = await fetch("/api/referrals/inbox", { cache: "no-store" })
    const b = await r.json()
    if (!r.ok) throw new Error(b.error || "تعذر تحميل الإحالات المسندة إليك.")
    setItems(b.referrals)
  }, [])
  useEffect(() => { load().catch(e => toast.error(e.message)).finally(() => setLoading(false)) }, [load])
  async function upload(item: Referral, file?: File) {
    if (!file) return
    const form = new FormData(); form.append("file", file); setBusy(true)
    try {
      const r = await fetch(`/api/operations/${encodeURIComponent(item.operationId)}/referrals/${encodeURIComponent(item.id)}/attachments`, { method: "POST", body: form })
      const b = await r.json(); if (!r.ok) throw new Error(b.error || "تعذر رفع المرفق.")
      await load(); toast.success("تم إرفاق المستند بالرد.")
    } catch (e) { toast.error(e instanceof Error ? e.message : "تعذر رفع المرفق.") }
    finally { setBusy(false) }
  }
  async function submit(item: Referral) {
    const value = draft[item.id] || { summary: item.responseSummary || "", decision: item.decision || "", notes: item.responseNotes || "" }
    if (!value.summary.trim()) { toast.error("اكتب الرد قبل الإرسال."); return }
    setBusy(true)
    try {
      const r = await fetch("/api/referrals/inbox", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ referralId: item.id, responseSummary: value.summary, decision: value.decision, responseNotes: value.notes }) })
      const b = await r.json()
      if (!r.ok) throw new Error(b.error || "تعذر إرسال الرد.")
      await load()
      toast.success("تم إرسال الرد إلى مسؤول الشكاوى وتسجيله في سجل التدقيق.")
    } catch (e) { toast.error(e instanceof Error ? e.message : "تعذر إرسال الرد.") }
    finally { setBusy(false) }
  }
  return <div className="mx-auto max-w-5xl space-y-5 text-right" dir="rtl">
    <div><h1 className="text-2xl font-bold">صندوق الإحالات الواردة</h1><p className="mt-1 text-sm text-muted-foreground">الإحالات المسندة إلى حسابك فقط. اكتب الرد والإجراء المتخذ ثم أرسله إلى مسؤول الشكاوى.</p></div>
    {loading ? <p>جارٍ تحميل الإحالات...</p> : items.length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">لا توجد إحالات مسندة إلى حسابك حالياً.</CardContent></Card> :
      items.map(item => <Card key={item.id}>
        <CardHeader className="border-b bg-muted/30"><CardTitle className="flex flex-wrap justify-between gap-2 text-base"><span>إحالة رقم {item.referralNumber} · {item.operation.operationNumber}</span><span className={item.status === "PENDING" ? "text-amber-700" : "text-emerald-700"}>{item.status === "PENDING" ? "بانتظار ردك" : item.status === "RESPONDED" ? "ردك قيد مراجعة مسؤول الشكاوى" : item.status === "APPROVED" ? "تم اعتماد الرد" : item.status}</span></CardTitle></CardHeader>
        <CardContent className="space-y-3 p-4 text-sm">
          <div className="grid gap-2 sm:grid-cols-2"><p><b>الموضوع:</b> {item.operation.subject}</p><p><b>المشروع:</b> {item.operation.projectName || "—"} ({item.operation.projectNumber || "—"})</p><p><b>الجهة المحيلة:</b> {item.referredByName}</p><p><b>تاريخ الإحالة:</b> {dateLabel(item.referredAt)}</p><p><b>الموعد المطلوب:</b> {dateLabel(item.dueAt)}</p><p><b>الفرع:</b> {item.operation.branch}</p></div>
          <div className="rounded-md bg-muted/40 p-3"><b>المطلوب في الإحالة:</b><p className="mt-1 whitespace-pre-wrap">{item.reason}</p></div>
          {item.attachments.length > 0 && <div><b>المرفقات:</b><div className="mt-1 flex flex-wrap gap-2">{item.attachments.map(f => <a key={f.id} className="text-primary underline" href={`/api/operations/${encodeURIComponent(item.operationId)}/attachments/${encodeURIComponent(f.id)}`}>{f.fileName}</a>)}</div></div>}
          {item.status === "PENDING" ? <div className="space-y-2 border-t pt-3">
            <label className="block text-sm font-semibold">نص الرد *</label><textarea rows={4} className="w-full rounded-md border bg-background p-2" value={draft[item.id]?.summary ?? ""} onChange={e => setDraft(p => ({ ...p, [item.id]: { summary: e.target.value, decision: p[item.id]?.decision || "", notes: p[item.id]?.notes || "" } }))} placeholder="اكتب الرد التفصيلي على ما ورد في الإحالة..." />
            <label className="block text-sm font-semibold">الإجراء أو القرار المتخذ</label><textarea rows={2} className="w-full rounded-md border bg-background p-2" value={draft[item.id]?.decision ?? ""} onChange={e => setDraft(p => ({ ...p, [item.id]: { summary: p[item.id]?.summary || "", decision: e.target.value, notes: p[item.id]?.notes || "" } }))} />
            <label className="block text-sm font-semibold">ملاحظات إضافية</label><textarea rows={2} className="w-full rounded-md border bg-background p-2" value={draft[item.id]?.notes ?? ""} onChange={e => setDraft(p => ({ ...p, [item.id]: { summary: p[item.id]?.summary || "", decision: p[item.id]?.decision || "", notes: e.target.value } }))} />
            <label className="block text-sm font-semibold">مرفق الرد (PDF أو صورة، حتى 8 ميجابايت)</label><input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={busy} onChange={e => { void upload(item, e.target.files?.[0]); e.currentTarget.value = "" }} />
            <Button disabled={busy} onClick={() => void submit(item)}>{busy ? "جارٍ الإرسال..." : "إرسال الرد إلى مسؤول الشكاوى"}</Button>
          </div> : <div className="rounded-md border border-amber-200 p-3"><b>الرد المرسل وينتظر مراجعة مسؤول الشكاوى:</b><p className="mt-1 whitespace-pre-wrap">{item.responseSummary}</p>{item.decision && <p className="mt-2"><b>الإجراء:</b> {item.decision}</p>}<p className="mt-2 text-xs text-muted-foreground">تاريخ الإرسال: {dateLabel(item.respondedAt)}</p></div>}
        </CardContent>
      </Card>)}
  </div>
}
