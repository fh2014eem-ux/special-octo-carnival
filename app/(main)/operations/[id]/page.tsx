"use client"

import { use, useEffect, useState } from "react"
import Link from "next/link"
import type { Operation } from "@/lib/types"
import { StatusBadge, TypeBadge } from "@/components/shared"
import { ProcessingPanel } from "@/components/operations/processing-panel"
import { ReferralsPanel } from "@/components/operations/referrals-panel"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { formatDateTime } from "@/lib/format"
import { ArrowRight, Loader2, CheckCircle2, CornerUpLeft, Building2 } from "lucide-react"
import { useAuth } from "@/lib/auth-context"

type OperationAttachment = { id: string; stage: string; fileName: string; mimeType: string; fileSize: number; createdAt: string }
type OperationWithAttachments = Operation & { attachmentRecords?: OperationAttachment[]; additionalData?: Record<string, unknown> }

const attachmentStageLabels: Record<string, string> = {
  RECEIPT: "مرفقات الاستقبال",
  INTERNAL_RESPONSE: "مرفقات المعالجة والرد",
  FINAL_CLOSING: "مرفقات الإغلاق",
}

export default function OperationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [op, setOp] = useState<Operation | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [reviewReason, setReviewReason] = useState("")
  const [reviewBusy, setReviewBusy] = useState(false)
  const [reviewError, setReviewError] = useState("")
  const [reviewSuccess, setReviewSuccess] = useState("")
  const [draftBusy, setDraftBusy] = useState(false)
  const [draftError, setDraftError] = useState("")
  const [draftSuccess, setDraftSuccess] = useState("")
  const [draftFields, setDraftFields] = useState({ name: "", phone: "", gender: "", capacity: "", accusedPerson: "", subject: "", description: "" })
  const { currentUser } = useAuth()

  useEffect(() => {
    const controller = new AbortController()
    async function loadOperation() {
      setLoading(true)
      setError("")
      try {
        const response = await fetch(`/api/operations/${encodeURIComponent(id)}`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        })
        const body = await response.json()
        if (!response.ok) {
          setError(typeof body.error === "string" ? body.error : "تعذر تحميل بيانات العملية.")
          setOp(null)
          return
        }
        const loaded = body.operation as OperationWithAttachments
        setOp(loaded)
        setDraftFields({
          name: loaded.name || "",
          phone: loaded.phone || "",
          gender: loaded.gender || "",
          capacity: loaded.capacity || "",
          accusedPerson: loaded.accusedPerson || "",
          subject: loaded.subject || "",
          description: loaded.description || "",
        })
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError("تعذر الاتصال بالخادم لتحميل بيانات العملية.")
          setOp(null)
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void loadOperation()
    return () => controller.abort()
  }, [id])

  const backLink = (
    <Button asChild variant="outline" size="sm" className="gap-1">
      <Link href="/operations">
        <ArrowRight className="size-4" />
        عودة لسجل العمليات
      </Link>
    </Button>
  )

  if (loading) {
    return <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 py-20 text-sm text-muted-foreground" dir="rtl"><Loader2 className="size-5 animate-spin" /> جارٍ تحميل بيانات العملية من قاعدة البيانات...</div>
  }

  if (error || !op) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 rounded-xl border bg-white p-6 text-right" dir="rtl">
        <p className="font-semibold text-red-700">{error || "العملية غير موجودة أو لا تملك صلاحية عرضها."}</p>
        {backLink}
      </div>
    )
  }

  const operationId = op.id
  const location = [op.province, op.directorate, op.isolation, op.village].filter(Boolean).join(" / ")
  const isSystemAdmin = currentUser?.role === "مدير النظام"
  const canReview = isSystemAdmin || currentUser?.role === "مسؤول شكاوى وامتثال"
  const isDataEntryOwner = currentUser?.role === "مدخل بيانات" && currentUser.id === op.createdById
  const workflowLabels: Record<string, string> = {
    PENDING_BRANCH_REVIEW: "بانتظار مراجعة مسؤول الشكاوى في الفرع",
    APPROVED: "معتمدة",
    RETURNED_TO_ENTRY: "معادة إلى مدخل البيانات للتصحيح",
    RETURNED_TO_BRANCH: "معادة إلى الفرع من الإدارة العامة",
  }

  async function saveCorrection() {
    setDraftBusy(true)
    setDraftError("")
    setDraftSuccess("")
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/draft`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          applicantName: draftFields.name,
          phone: draftFields.phone,
          gender: draftFields.gender,
          applicantRole: draftFields.capacity,
          defendant: draftFields.accusedPerson,
          subject: draftFields.subject,
          description: draftFields.description,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "تعذر حفظ التصحيحات.")
      setOp(current => current ? { ...current, name: draftFields.name, phone: draftFields.phone, gender: draftFields.gender, capacity: draftFields.capacity, accusedPerson: draftFields.accusedPerson, subject: draftFields.subject, description: draftFields.description, workflowStatus: "PENDING_BRANCH_REVIEW", reviewNote: "" } : current)
      setDraftSuccess("تم حفظ التصحيحات وإعادة العملية إلى مسؤول الشكاوى للمراجعة.")
    } catch (cause) {
      setDraftError(cause instanceof Error ? cause.message : "حدث خطأ أثناء حفظ التصحيحات.")
    } finally {
      setDraftBusy(false)
    }
  }

  async function submitReview(action: "APPROVE" | "RETURN_TO_ENTRY" | "RETURN_TO_BRANCH") {
    if (action !== "APPROVE" && !reviewReason.trim()) {
      setReviewError("اكتب سبب إعادة العملية أولاً.")
      return
    }
    setReviewBusy(true)
    setReviewError("")
    setReviewSuccess("")
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/review`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action, reason: reviewReason }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "تعذر حفظ قرار المراجعة.")
      setOp(current => current ? { ...current, workflowStatus: payload.operation.workflowStatus, reviewNote: payload.operation.reviewNote, branch: payload.operation.branch } : current)
      setReviewSuccess("تم حفظ قرار المراجعة وتسجيله في سجل التدقيق.")
      setReviewReason("")
    } catch (cause) {
      setReviewError(cause instanceof Error ? cause.message : "حدث خطأ أثناء المراجعة.")
    } finally {
      setReviewBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 dir-rtl text-right">
      <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border">
        <div className="flex items-center gap-3">
          <span className="font-mono text-lg font-bold text-blue-700">{op.operationNo}</span>
          <StatusBadge status={op.status} />
          <TypeBadge type={op.type} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(op as OperationWithAttachments).additionalData?.stage1Saved === true && (op as OperationWithAttachments).additionalData?.stage3Saved !== true && op.status !== "مغلقة" && (
            <Button asChild size="sm" className="bg-blue-900 text-white">
              <Link href={"/operations/new?resume=" + encodeURIComponent(op.id)}>استكمال / تعديل المراحل</Link>
            </Button>
          )}
          {backLink}
        </div>
      </div>

      <Card className="border-border/60">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm" dir="rtl">
          <div>
            <p className="font-bold text-gray-800">مراجعة واعتماد العملية</p>
            <p className="mt-1 text-xs text-gray-600">{workflowLabels[op.workflowStatus || "APPROVED"] || "حالة المراجعة غير محددة"}</p>
            {op.reviewNote && <p className="mt-1 text-xs text-amber-700">ملاحظة المراجعة: {op.reviewNote}</p>}
          </div>
          {canReview && ["PENDING_BRANCH_REVIEW", "RETURNED_TO_BRANCH"].includes(op.workflowStatus || "") && (
            <div className="w-full space-y-2">
              <label className="block text-xs font-semibold text-gray-700">سبب الإعادة (إلزامي عند الإعادة)</label>
              <textarea value={reviewReason} onChange={event => setReviewReason(event.target.value)} rows={2} className="w-full rounded-lg border p-2 text-right" placeholder="اكتب ملاحظات التصحيح المطلوبة..." />
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={reviewBusy} onClick={() => void submitReview("APPROVE")} className="gap-1"><CheckCircle2 className="size-4" /> اعتماد العملية</Button>
                <Button type="button" variant="outline" disabled={reviewBusy || !reviewReason.trim()} onClick={() => void submitReview("RETURN_TO_ENTRY")} className="gap-1"><CornerUpLeft className="size-4" /> إعادة لمدخل البيانات</Button>
                {isSystemAdmin && <Button type="button" variant="outline" disabled={reviewBusy || !reviewReason.trim()} onClick={() => void submitReview("RETURN_TO_BRANCH")} className="gap-1"><Building2 className="size-4" /> إعادة إلى الفرع</Button>}
              </div>
            </div>
          )}
          {reviewError && <p role="alert" className="w-full text-xs text-red-700">{reviewError}</p>}
          {reviewSuccess && <p role="status" className="w-full text-xs text-emerald-700">{reviewSuccess}</p>}
        </CardContent>
      </Card>

      {isDataEntryOwner && op.workflowStatus === "RETURNED_TO_ENTRY" && (
        <Card className="border-amber-300">
          <CardHeader className="bg-amber-50 py-3 border-b">
            <CardTitle className="text-sm font-bold text-amber-900">تصحيح العملية المعادة إليك</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-4 text-xs" dir="rtl">
            <p className="text-amber-800">سبب الإعادة: {op.reviewNote || "يرجى مراجعة ملاحظات مسؤول الشكاوى."}</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="space-y-1"><span className="block font-semibold">اسم مقدم العملية</span><input value={draftFields.name} onChange={event => setDraftFields(current => ({ ...current, name: event.target.value }))} className="w-full rounded-lg border p-2" /></label>
              <label className="space-y-1"><span className="block font-semibold">رقم الهاتف</span><input value={draftFields.phone} onChange={event => setDraftFields(current => ({ ...current, phone: event.target.value }))} inputMode="numeric" className="w-full rounded-lg border p-2" /></label>
              <label className="space-y-1"><span className="block font-semibold">الجنس</span><select value={draftFields.gender} onChange={event => setDraftFields(current => ({ ...current, gender: event.target.value }))} className="w-full rounded-lg border bg-white p-2"><option value="">اختر</option><option value="ذكر">ذكر</option><option value="أنثى">أنثى</option></select></label>
              <label className="space-y-1"><span className="block font-semibold">صفة مقدم العملية</span><input value={draftFields.capacity} onChange={event => setDraftFields(current => ({ ...current, capacity: event.target.value }))} className="w-full rounded-lg border p-2" /></label>
              <label className="space-y-1 md:col-span-2"><span className="block font-semibold">الطرف المشكو به</span><input value={draftFields.accusedPerson} onChange={event => setDraftFields(current => ({ ...current, accusedPerson: event.target.value }))} className="w-full rounded-lg border p-2" /></label>
              <label className="space-y-1 md:col-span-2"><span className="block font-semibold">موضوع العملية</span><input value={draftFields.subject} onChange={event => setDraftFields(current => ({ ...current, subject: event.target.value }))} className="w-full rounded-lg border p-2" /></label>
              <label className="space-y-1 md:col-span-2"><span className="block font-semibold">ملخص العملية</span><textarea value={draftFields.description} onChange={event => setDraftFields(current => ({ ...current, description: event.target.value }))} rows={4} className="w-full rounded-lg border p-2" /></label>
            </div>
            {draftError && <p role="alert" className="text-red-700">{draftError}</p>}
            {draftSuccess && <p role="status" className="text-emerald-700">{draftSuccess}</p>}
            <Button type="button" disabled={draftBusy} onClick={() => void saveCorrection()}>{draftBusy ? "جارٍ الحفظ..." : "حفظ التصحيح وإعادة الإرسال للمراجعة"}</Button>
          </CardContent>
        </Card>
      )}

      <Card className="border-border/60">
        <CardHeader className="bg-gray-50/50 py-3 border-b">
          <CardTitle className="text-sm font-bold text-gray-800">بيانات التسجيل الأساسية (المرحلة الأولى)</CardTitle>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 text-xs">
          <div><span className="text-gray-400 block mb-0.5">مقدّم الطلب:</span><strong className="text-gray-800">{op.name || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">رقم الهاتف:</span><strong className="text-gray-800 font-mono">{op.phone || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">الصفة:</span><strong className="text-gray-800">{op.capacity || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">الجهة المشتكى عليها:</span><strong className="text-gray-800">{op.against || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">قناة الاستقبال:</span><strong className="text-blue-600 font-bold">{op.channel || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">الموقع:</span><strong className="text-gray-800">{location || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">المشروع:</span><strong className="text-gray-800">{op.projectName || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">تاريخ التسجيل:</span><strong className="text-gray-800 font-mono">{formatDateTime(op.createdAt)}</strong></div>
          <div className="md:col-span-3 lg:col-span-4 bg-gray-50 p-2.5 rounded-lg border border-gray-100 mt-1">
            <span className="text-gray-400 block mb-0.5 font-bold">موضوع ووصف الشكوى/البلاغ:</span>
            <p className="text-gray-700 font-medium">{op.subject} — {op.description}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardHeader className="bg-gray-50/50 py-3 border-b">
          <CardTitle className="text-sm font-bold text-gray-800">تفاصيل التصنيف والمعالجة والرد والإغلاق</CardTitle>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div><span className="text-gray-400 block mb-0.5">التصنيف الرئيسي / الفرعي:</span><strong>{op.mainClass || "—"} / {op.subClass || "—"} / {op.subClass2 || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">الحساسية والأولوية:</span><strong>{op.sensitivity || "—"} / {op.priority || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">المشروع:</span><strong>{op.projectNo || op.projectNumber || "—"} — {op.projectName || "—"}</strong></div>
          <div className="md:col-span-2 lg:col-span-3 rounded-lg border bg-slate-50 p-3"><span className="block text-gray-400 mb-1 font-semibold">بيانات إضافية:</span><p className="whitespace-pre-wrap">{String((op as OperationWithAttachments).additionalData?.additionalData || "—")}</p></div>
          <div className="md:col-span-2 lg:col-span-3 rounded-lg border p-3"><span className="block text-gray-400 mb-1 font-semibold">المعالجة / الرد الداخلي:</span><p className="whitespace-pre-wrap">{op.officerReply || "—"}</p></div>
          <div className="md:col-span-2 lg:col-span-3 rounded-lg border p-3"><span className="block text-gray-400 mb-1 font-semibold">الإجراء المتخذ / الإغلاق:</span><p className="whitespace-pre-wrap">{op.closure || "—"}</p></div>
          <div className="md:col-span-2 lg:col-span-3 rounded-lg border p-3"><span className="block text-gray-400 mb-1 font-semibold">رسالة الرد النهائية:</span><p className="whitespace-pre-wrap">{op.message || "—"}</p></div>
          <div><span className="text-gray-400 block mb-0.5">قنوات الرد:</span><strong>{op.replyChannels?.join("، ") || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">التقييم النهائي:</span><strong>{op.evaluation || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">يتطلب تحليلاً:</span><strong>{op.needsAnalysis || "—"}</strong></div>
          <div><span className="text-gray-400 block mb-0.5">حالة حفظ المراحل:</span><strong>{(op as OperationWithAttachments).additionalData?.stage3Saved ? "المراحل الثلاث محفوظة" : (op as OperationWithAttachments).additionalData?.stage2Saved ? "المرحلتان الأولى والثانية محفوظتان" : (op as OperationWithAttachments).additionalData?.stage1Saved ? "المرحلة الأولى محفوظة" : "سجل سابق / حالة غير محددة"}</strong></div>
        </CardContent>
      </Card>
      {(op as OperationWithAttachments).attachmentRecords?.length ? (
        <Card className="border-border/60">
          <CardHeader className="bg-gray-50/50 py-3 border-b">
            <CardTitle className="text-sm font-bold text-gray-800">المرفقات والوثائق</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {(op as OperationWithAttachments).attachmentRecords?.map((attachment) => (
              <div key={attachment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-800 break-all">{attachment.fileName}</p>
                  <p className="text-xs text-muted-foreground">{attachmentStageLabels[attachment.stage] || "مرفق"} · {(attachment.fileSize / 1024).toFixed(1)} كيلوبايت</p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <a href={`/api/operations/${encodeURIComponent(operationId)}/attachments/${encodeURIComponent(attachment.id)}`}>تنزيل المرفق</a>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {canReview && (
        <>
          <ProcessingPanel op={op} />
          <ReferralsPanel operationId={op.id} />
        </>
      )}
    </div>
  )
}
