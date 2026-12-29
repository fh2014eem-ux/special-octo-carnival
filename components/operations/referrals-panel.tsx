"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

type Respondent = {
  id: string
  name: string
  email: string | null
  active: boolean
  projectName: string | null
  notes: string | null
}

type Referral = {
  id: string
  referralNumber: number
  referredAt: string
  dueAt: string | null
  status: string
  referredTo: string
  reason: string
  recipientUserId: string | null
  recipient: { id: string; name: string; username: string; role: string } | null
  responseSummary: string | null
  decision: string | null
  responseNotes: string | null
  respondedAt: string | null
  respondents: Respondent[]
  attachments: { id: string; fileName: string; mimeType: string; fileSize: number }[]
}

const statusLabels: Record<string, string> = {
  PENDING: "بانتظار الرد",
  RESPONDED: "رد الموظف - بانتظار الاعتماد",
  APPROVED: "معتمد من مسؤول الشكاوى",
  CANCELLED: "ملغاة",
}

function dateLabel(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("ar-YE")
}

export function ReferralsPanel({ operationId }: { operationId: string }) {
  const [referrals, setReferrals] = useState<Referral[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [referredTo, setReferredTo] = useState("")
  const [reason, setReason] = useState("")
  const [dueAt, setDueAt] = useState("")
  const [initialRespondents, setInitialRespondents] = useState("")
  const [recipientUserId, setRecipientUserId] = useState("")
  const [recipients, setRecipients] = useState<{ id: string; name: string; username: string; role: string }[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [responseSummary, setResponseSummary] = useState<Record<string, string>>({})
  const [decision, setDecision] = useState<Record<string, string>>({})
  const [newRespondent, setNewRespondent] = useState<Record<string, string>>({})

  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/referrals`, {
      cache: "no-store",
      signal,
    })
    const body = await response.json()
    if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "تعذر تحميل الإحالات.")
    setReferrals(body.referrals as Referral[])
  }, [operationId])

  useEffect(() => {
    fetch("/api/referrals/recipients", { cache: "no-store" }).then(async response => {
      const body = await response.json()
      if (response.ok) setRecipients(body.users || [])
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    load(controller.signal)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          toast.error(error instanceof Error ? error.message : "تعذر تحميل الإحالات.")
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [load])

  async function createReferral() {
    if (!referredTo.trim() || !reason.trim() || !recipientUserId) {
      toast.error("يرجى تحديد الجهة وسبب الإحالة واختيار حساب الموظف المحال إليه.")
      return
    }
    setSaving(true)
    try {
      const respondents = initialRespondents.split("\n").map((name) => name.trim()).filter(Boolean).map((name) => ({ name }))
      const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/referrals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referredTo: referredTo.trim(),
          recipientUserId,
          reason: reason.trim(),
          dueAt: dueAt ? new Date(`${dueAt}T23:59:00`).toISOString() : null,
          respondents,
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "تعذر إنشاء الإحالة.")
      setReferredTo("")
      setReason("")
      setDueAt("")
      setInitialRespondents("")
      setRecipientUserId("")
      await load()
      toast.success("تم حفظ الإحالة والمعنيين بالرد.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ الإحالة.")
    } finally {
      setSaving(false)
    }
  }

  async function updateResponse(referral: Referral) {
    const summary = (responseSummary[referral.id] ?? referral.responseSummary ?? "").trim()
    if (!summary) {
      toast.error("يرجى إدخال ملخص الرد قبل اعتماده.")
      return
    }
    setSaving(true)
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/referrals/${encodeURIComponent(referral.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "APPROVED",
          responseSummary: summary,
          decision: (decision[referral.id] ?? referral.decision ?? "").trim(),
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "تعذر حفظ الرد.")
      await load()
      toast.success("تم اعتماد رد الإحالة وتسجيل الاعتماد في سجل التدقيق.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ الرد.")
    } finally {
      setSaving(false)
    }
  }

  async function addRespondent(referral: Referral) {
    const name = (newRespondent[referral.id] ?? "").trim()
    if (!name) {
      toast.error("يرجى إدخال اسم المعني بالرد.")
      return
    }
    setSaving(true)
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/referrals/${encodeURIComponent(referral.id)}/respondents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "تعذرت إضافة المعني بالرد.")
      setNewRespondent((previous) => ({ ...previous, [referral.id]: "" }))
      await load()
      toast.success("تمت إضافة المعني بالرد.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذرت إضافة المعني بالرد.")
    } finally {
      setSaving(false)
    }
  }

  async function uploadAttachment(referral: Referral, file?: File) {
    if (!file) return
    const form = new FormData()
    form.append("file", file)
    setSaving(true)
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/referrals/${encodeURIComponent(referral.id)}/attachments`, {
        method: "POST",
        body: form,
      })
      const body = await response.json()
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "تعذر رفع المرفق.")
      await load()
      toast.success("تم إرفاق المستند بالإحالة.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر رفع المرفق.")
    } finally {
      setSaving(false)
    }
  }
  async function setRespondentActive(referral: Referral, respondent: Respondent) {
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/referrals/${encodeURIComponent(referral.id)}/respondents`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ respondentId: respondent.id, active: !respondent.active }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "تعذر تحديث التكليف.")
      await load()
      toast.success("تم تحديث حالة التكليف.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تحديث التكليف.")
    }
  }

  return (
    <Card className="border-border/60" dir="rtl">
      <CardHeader className="border-b bg-gray-50/50 py-3">
        <CardTitle className="text-sm font-bold text-gray-800">الإحالات والردود والمتابعة</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium">الجهة المحال إليها *</span>
            <input value={referredTo} onChange={(event) => setReferredTo(event.target.value)} maxLength={300} className="w-full rounded-md border bg-background px-3 py-2" placeholder="اسم الإدارة أو الجهة" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium">حساب الموظف المحال إليه *</span>
            <select value={recipientUserId} onChange={(event) => setRecipientUserId(event.target.value)} className="w-full rounded-md border bg-background px-3 py-2"><option value="">اختر حساب الموظف</option>{recipients.map(person => <option key={person.id} value={person.id}>{person.name} · {person.username} · {person.role}</option>)}</select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium">الموعد المستهدف للرد</span>
            <input type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className="w-full rounded-md border bg-background px-3 py-2" />
          </label>
          <label className="space-y-1 text-sm md:col-span-2">
            <span className="font-medium">سبب الإحالة / المطلوب من الجهة *</span>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={4000} rows={3} className="w-full rounded-md border bg-background px-3 py-2" placeholder="اكتب موضوع الإحالة والمطلوب اتخاذه..." />
          </label>
          <label className="space-y-1 text-sm md:col-span-2">
            <span className="font-medium">المعنيون بالرد (اسم في كل سطر)</span>
            <textarea value={initialRespondents} onChange={(event) => setInitialRespondents(event.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2" placeholder={"مثال:\nمدير المشروع\nمسؤول المتابعة"} />
          </label>
        </div>
        <div className="flex justify-start">
          <Button onClick={createReferral} disabled={saving}>حفظ إحالة جديدة</Button>
        </div>

        <div className="border-t pt-4">
          <h3 className="mb-3 text-sm font-bold">سجل الإحالات السابقة</h3>
          {loading ? <p className="text-sm text-muted-foreground">جارٍ تحميل الإحالات...</p> : referrals.length === 0 ? (
            <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">لا توجد إحالات مسجلة لهذه العملية.</p>
          ) : (
            <div className="space-y-3">
              {referrals.map((referral) => (
                <div key={referral.id} className="rounded-lg border p-3">
                  <button type="button" onClick={() => setExpanded(expanded === referral.id ? null : referral.id)} className="flex w-full flex-wrap items-center justify-between gap-2 text-right">
                    <span className="font-semibold">إحالة رقم {referral.referralNumber} · {referral.referredTo}{referral.recipient ? ` · مسندة إلى: ${referral.recipient.name}` : " · إحالة قديمة غير مرتبطة بحساب"}</span>
                    <span className={referral.status === "PENDING" && referral.dueAt && new Date(referral.dueAt).getTime() < Date.now() ? "text-xs font-semibold text-red-700" : "text-xs text-muted-foreground"}>
                      {referral.status === "PENDING" && referral.dueAt && new Date(referral.dueAt).getTime() < Date.now() ? "متأخرة عن موعد الرد" : (statusLabels[referral.status] ?? referral.status)}
                      {" · تاريخ الإحالة: "}{dateLabel(referral.referredAt)}{" · موعد الرد: "}{dateLabel(referral.dueAt)}
                    </span>
                  </button>
                  {expanded === referral.id && (
                    <div className="mt-4 space-y-4 border-t pt-3">
                      <p className="whitespace-pre-wrap text-sm">{referral.reason}</p>
                      <div className="space-y-2">
                        <h4 className="text-sm font-semibold">المعنيون بالرد</h4>
                        {referral.respondents.map((person) => (
                          <div key={person.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm">
                            <span>{person.name} {person.projectName ? `· ${person.projectName}` : ""} {!person.active ? "· (غير مكلّف حالياً)" : ""}</span>
                            <Button size="sm" variant="outline" onClick={() => setRespondentActive(referral, person)}>{person.active ? "إيقاف التكليف" : "إعادة التكليف"}</Button>
                          </div>
                        ))}
                        <div className="flex flex-wrap gap-2">
                          <input value={newRespondent[referral.id] ?? ""} onChange={(event) => setNewRespondent((previous) => ({ ...previous, [referral.id]: event.target.value }))} className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm" placeholder="اسم معني جديد بالرد" />
                          <Button size="sm" variant="outline" onClick={() => addRespondent(referral)} disabled={saving}>إضافة</Button>
                        </div>
                      </div>
                      <div className="space-y-2 rounded-md bg-muted/30 p-3">
                        <h4 className="text-sm font-semibold">تسجيل الرد</h4>
                        <textarea value={responseSummary[referral.id] ?? referral.responseSummary ?? ""} onChange={(event) => setResponseSummary((previous) => ({ ...previous, [referral.id]: event.target.value }))} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="ملخص الرد الوارد من الجهة..." />
                        <input value={decision[referral.id] ?? referral.decision ?? ""} onChange={(event) => setDecision((previous) => ({ ...previous, [referral.id]: event.target.value }))} className="w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="القرار أو الإجراء الناتج (اختياري)" />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">تاريخ الرد: {dateLabel(referral.respondedAt)}</span>
                          {referral.status === "RESPONDED" ? <Button size="sm" onClick={() => updateResponse(referral)} disabled={saving}>اعتماد رد الموظف</Button> : referral.status === "PENDING" ? <span className="text-xs text-muted-foreground">بانتظار رد الموظف؛ لا يمكن الاعتماد قبل وصول الرد.</span> : referral.status === "APPROVED" ? <span className="text-xs font-semibold text-emerald-700">تم اعتماد الرد</span> : null}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <h4 className="text-sm font-semibold">مرفقات الإحالة</h4>
                        <label className="inline-flex cursor-pointer items-center rounded-md border px-3 py-2 text-xs font-medium hover:bg-muted">
                          إرفاق ملف PDF أو صورة
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                            className="sr-only"
                            disabled={saving}
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              void uploadAttachment(referral, file)
                              event.currentTarget.value = ""
                            }}
                          />
                        </label>
                        {referral.attachments.length > 0 ? (
                          <div className="space-y-1">
                            {referral.attachments.map((file) => (
                              <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs">
                                <span className="break-all">{file.fileName} · {(file.fileSize / 1024).toFixed(1)} كيلوبايت</span>
                                <a className="font-semibold text-primary underline" href={`/api/operations/${encodeURIComponent(operationId)}/attachments/${encodeURIComponent(file.id)}`}>تنزيل</a>
                              </div>
                            ))}
                          </div>
                        ) : <p className="text-xs text-muted-foreground">لا توجد مرفقات لهذه الإحالة.</p>}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
