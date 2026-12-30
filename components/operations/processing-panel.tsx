"use client"

import { useState } from "react"
import { toast } from "sonner"
import type { Operation } from "@/lib/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CompactFilePicker } from "@/components/ui/compact-file-picker"
import { Field, SelectField, TextAreaField, TextField } from "@/components/form/fields"
import { ClassificationPicker } from "@/components/form/classification-picker"
import { SENSITIVITY, STATUS, STATUS_LIST, RESPONSE_CHANNELS, MESSAGE_CHANNELS, EVALUATIONS } from "@/lib/data/constants"

export function ProcessingPanel({ op }: { op: Operation }) {
  const [mainClass, setMainClass] = useState(op.mainClass ?? "")
  const [subClass, setSubClass] = useState(op.subClass ?? "")
  const [sensitivity, setSensitivity] = useState(op.sensitivity ?? "")
  const [minutesNo, setMinutesNo] = useState(op.minutesNo ?? "")
  const [officerReply, setOfficerReply] = useState(op.officerReply ?? "")
  const [responder, setResponder] = useState(op.responder ?? "")
  const [status, setStatus] = useState(op.status)

  // شرط إظهار رقم المحضر فقط مع قناة "صندوق الشكاوى"
  const isComplaintBox = op.channel === "صندوق الشكاوى"

  async function saveProcessing() {
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(op.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mainClass,
          subClass,
          sensitivity,
          minutesNo: isComplaintBox ? minutesNo.trim() : "",
          internalReply: officerReply.trim(),
          responder,
          status: status === STATUS.NEW ? STATUS.PROCESSING : status,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error(typeof result.error === "string" ? result.error : "تعذر حفظ بيانات المعالجة.")
        return
      }
      if (status === STATUS.NEW) setStatus(STATUS.PROCESSING)
      toast.success("تم حفظ بيانات المعالجة في قاعدة البيانات")
    } catch {
      toast.error("تعذر الاتصال بالخادم؛ لم يتم تأكيد حفظ المعالجة.")
    }
  }

  const [closure, setClosure] = useState(op.closure ?? "")
  const [replyChannels, setReplyChannels] = useState<string[]>(op.replyChannels ?? [])
  const [message, setMessage] = useState(op.message ?? "")
  const [evaluation, setEvaluation] = useState(op.evaluation ?? "")
  const [closingAttachment, setClosingAttachment] = useState<File | null>(null)

  const needsMessage = replyChannels.some((c) => MESSAGE_CHANNELS.includes(c))

  function toggleChannel(c: string) {
    setReplyChannels((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))
  }

  function closeOperation() {
    if (!closure.trim()) {
      toast.error("يرجى إدخال ملخص الإجراء المتخذ للإغلاق.")
      return
    }
    if (replyChannels.length === 0) {
      toast.error("يرجى اختيار قناة رد واحدة على الأقل.")
      return
    }
    if (needsMessage && !message.trim()) {
      toast.error("قناة الرد المختارة تتطلب كتابة نص الرسالة.")
      return
    }
    if (!closingAttachment) {
      toast.error("أرفق مستند الإغلاق قبل إغلاق العملية.")
      return
    }

    void (async () => {
      try {
        const form = new FormData()
        form.append("payload", JSON.stringify({
          finalClosingText: closure.trim(),
          replyChannels,
          replyMessage: message.trim(),
          finalEvaluation: evaluation,
          status: STATUS.CLOSED,
        }))
        form.append("attachment3", closingAttachment)
        const response = await fetch(`/api/operations/${encodeURIComponent(op.id)}`, {
          method: "PATCH",
          body: form,
        })
        const result = await response.json()
        if (!response.ok) {
          toast.error(typeof result.error === "string" ? result.error : "تعذر إغلاق العملية.")
          return
        }
        setStatus(STATUS.CLOSED)
        toast.success("تم حفظ الإغلاق في قاعدة البيانات")
      } catch {
        toast.error("تعذر الاتصال بالخادم؛ لم يتم تأكيد إغلاق العملية.")
      }
    })()
  }

  const isClosed = op.status === STATUS.CLOSED || status === STATUS.CLOSED

  return (
    <div className="flex flex-col gap-6">
      {/* المرحلة الثانية: المعالجة والتصنيف */}
      <Card className="border-border/60">
        <CardHeader className="bg-gray-50/50 py-3 border-b">
          <CardTitle className="text-sm font-bold text-gray-800">المرحلة الثانية · المعالجة والتصنيف</CardTitle>
        </CardHeader>

        <CardContent className="p-5 flex flex-col gap-4">
          <ClassificationPicker
            mainClass={mainClass}
            subClass={subClass}
            onChange={(v) => {
              setMainClass(v.mainClass)
              setSubClass(v.subClass)
            }}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SelectField
              label="درجة الحساسية"
              value={sensitivity}
              options={SENSITIVITY}
              onChange={setSensitivity}
            />

            {/* يظهر حقل رقم المحضر حصراً مع صندوق الشكاوى */}
            {isComplaintBox && (
              <TextField
                label="رقم المحضر"
                value={minutesNo}
                onChange={setMinutesNo}
                placeholder="أدخل رقم المحضر الخاص بالصندوق"
              />
            )}

            <TextField
              label="جهة الرد / المعالج"
              value={responder}
              onChange={setResponder}
              placeholder="اكتب اسم المعالج أو الجهة"
            />

            <SelectField
              label="الحالة"
              value={status}
              options={STATUS_LIST}
              onChange={(v) => setStatus(v as Operation["status"])}
            />
          </div>

          <TextAreaField
            label="رد / ملاحظات المختص"
            value={officerReply}
            onChange={setOfficerReply}
            placeholder="أدخل رد المختص أو ملاحظات المعالجة..."
            rows={3}
          />

          <div className="flex justify-end pt-2">
            <Button onClick={saveProcessing} disabled={isClosed}>
              حفظ المعالجة
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* المرحلة الثالثة: الإغلاق والرد */}
      <Card className="border-border/60">
        <CardHeader className="bg-gray-50/50 py-3 border-b">
          <CardTitle className="text-sm font-bold text-gray-800">المرحلة الثالثة · الإغلاق والرد</CardTitle>
        </CardHeader>

        <CardContent className="p-5 flex flex-col gap-4">
          <TextAreaField
            label="ملخص الإجراء المتخذ / الإغلاق"
            value={closure}
            onChange={setClosure}
            placeholder="اذكر الإجراء النهائي وكيفية معالجة العملية..."
            rows={3}
          />

          <Field label="قنوات الرد" hint="يمكن اختيار أكثر من قناة">
            <div className="flex flex-wrap gap-2">
              {RESPONSE_CHANNELS.map((c) => {
                const active = replyChannels.includes(c)
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleChannel(c)}
                    className={
                      "rounded-full border px-3 py-1 text-xs font-semibold transition-colors " +
                      (active
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-gray-300 bg-gray-50 text-gray-600 hover:bg-gray-100")
                    }
                  >
                    {c}
                  </button>
                )
              })}
            </div>
          </Field>

          {needsMessage && (
            <TextAreaField
              label="نص رسالة الرد"
              value={message}
              onChange={setMessage}
              placeholder="اكتب نص الرسالة التي سترسل لمقدّم الطلب..."
              rows={3}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              label="تقييم العملية"
              value={evaluation}
              options={EVALUATIONS}
              onChange={setEvaluation}
            />
          </div>

          <Field label="مرفق الإغلاق" hint="إلزامي: PDF أو JPG أو PNG، بحد أقصى 4 ميجابايت">
            <CompactFilePicker
              label="إرفاق مستند إغلاق العملية"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onFiles={(files) => setClosingAttachment(files[0] || null)}
            />
            {closingAttachment && <span className="text-xs text-muted-foreground">{closingAttachment.name}</span>}
          </Field>

          <div className="flex justify-end pt-2">
            <Button
              onClick={closeOperation}
              disabled={isClosed}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isClosed ? "العملية مغلقة" : "إغلاق العملية"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}