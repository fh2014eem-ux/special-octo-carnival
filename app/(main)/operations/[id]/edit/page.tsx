"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

type EditableOperation = {
  id: string
  operationNumber: string
  applicantName: string
  gender: string
  phone: string
  applicantRole: string
  governorate: string
  directorate: string
  subDistrict: string
  villageOrNeighborhood: string
  subject: string
  description: string
  reviewNote: string
}

const EMPTY: EditableOperation = {
  id: "", operationNumber: "", applicantName: "", gender: "", phone: "",
  applicantRole: "", governorate: "", directorate: "", subDistrict: "",
  villageOrNeighborhood: "", subject: "", description: "", reviewNote: "",
}

export default function CorrectReturnedOperationPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [operation, setOperation] = useState<EditableOperation>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/operations/${encodeURIComponent(params.id)}/draft`, {
      cache: "no-store", credentials: "same-origin", signal: controller.signal,
    }).then(async response => {
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || "تعذر تحميل العملية المعادة.")
      setOperation({ ...EMPTY, ...payload.operation })
    }).catch(error => {
      if (error instanceof Error && error.name === "AbortError") return
      toast.error(error instanceof Error ? error.message : "تعذر تحميل العملية.")
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [params.id])

  const update = (key: keyof EditableOperation, value: string) => {
    setOperation(previous => ({ ...previous, [key]: value }))
  }

  const submit = async () => {
    setSaving(true)
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(params.id)}/draft`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(operation),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || "تعذر حفظ التصحيح.")
      toast.success("تم حفظ التصحيح وإعادة العملية إلى مسؤول الشكاوى للمراجعة.")
      router.push("/operations")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ التصحيح.")
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="p-8 text-center text-sm text-slate-500">جارٍ تحميل بيانات العملية...</div>

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-5 dir-rtl text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900">تصحيح عملية معادة من مسؤول الشكاوى</h1>
          <p className="text-xs text-slate-500 mt-1">رقم العملية: {operation.operationNumber}</p>
        </div>
        <Button variant="outline" onClick={() => router.push("/operations")}>العودة إلى السجل</Button>
      </div>

      {operation.reviewNote && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="p-4">
            <p className="text-xs font-bold text-amber-900 mb-1">ملاحظات مسؤول الشكاوى المطلوب معالجتها</p>
            <p className="text-sm text-amber-950 whitespace-pre-wrap">{operation.reviewNote}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">البيانات القابلة للتصحيح</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="text-xs font-semibold">اسم مقدم العملية
            <Input className="mt-1" value={operation.applicantName} onChange={e => update("applicantName", e.target.value)} />
          </label>
          <label className="text-xs font-semibold">رقم الهاتف (9 أرقام)
            <Input className="mt-1" inputMode="numeric" maxLength={9} value={operation.phone} onChange={e => update("phone", e.target.value.replace(/\D/g, "").slice(0, 9))} />
          </label>
          <label className="text-xs font-semibold">الجنس
            <select className="mt-1 w-full rounded-md border p-2 text-sm" value={operation.gender} onChange={e => update("gender", e.target.value)}>
              <option value="">اختر</option><option value="ذكر">ذكر</option><option value="أنثى">أنثى</option>
            </select>
          </label>
          <label className="text-xs font-semibold">صفة مقدم العملية
            <Input className="mt-1" value={operation.applicantRole} onChange={e => update("applicantRole", e.target.value)} />
          </label>
          <label className="text-xs font-semibold">المحافظة
            <Input className="mt-1" value={operation.governorate} onChange={e => update("governorate", e.target.value)} />
          </label>
          <label className="text-xs font-semibold">المديرية
            <Input className="mt-1" value={operation.directorate} onChange={e => update("directorate", e.target.value)} />
          </label>
          <label className="text-xs font-semibold">العزلة
            <Input className="mt-1" value={operation.subDistrict} onChange={e => update("subDistrict", e.target.value)} />
          </label>
          <label className="text-xs font-semibold">القرية / الحي
            <Input className="mt-1" value={operation.villageOrNeighborhood} onChange={e => update("villageOrNeighborhood", e.target.value)} />
          </label>
          <label className="text-xs font-semibold md:col-span-2">موضوع العملية
            <Input className="mt-1" value={operation.subject} onChange={e => update("subject", e.target.value)} />
          </label>
          <label className="text-xs font-semibold md:col-span-2">وصف العملية
            <Textarea className="mt-1 min-h-32" value={operation.description} onChange={e => update("description", e.target.value)} />
          </label>
        </CardContent>
      </Card>

      <div className="flex justify-start gap-2">
        <Button onClick={() => void submit()} disabled={saving} className="bg-blue-900 text-white">
          {saving ? "جارٍ حفظ التصحيح..." : "حفظ التصحيح وإعادة الإرسال للمراجعة"}
        </Button>
        <Button variant="outline" onClick={() => router.push("/operations")} disabled={saving}>إلغاء</Button>
      </div>
    </div>
  )
}
