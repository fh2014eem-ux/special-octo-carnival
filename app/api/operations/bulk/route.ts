import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { POST as createOperation } from "../route"
import { getAuthenticatedUser } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_RECORDS = 25
const MAX_ATTACHMENTS = 10
const MAX_FILE_SIZE = 8 * 1024 * 1024
const MAX_TOTAL_FILE_SIZE = 20 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])

type BatchItem = {
  name?: unknown
  phone?: unknown
  gender?: unknown
  village?: unknown
  altPhone?: unknown
  email?: unknown
  capacity?: unknown
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: "تعذر قراءة بيانات الإدخال الجماعي." }, { status: 400 })
  }

  let common: Record<string, unknown>
  let items: BatchItem[]
  try {
    const rawCommon = form.get("common")
    const rawItems = form.get("items")
    if (typeof rawCommon !== "string" || typeof rawItems !== "string") throw new Error("missing")
    const parsedCommon: unknown = JSON.parse(rawCommon)
    const parsedItems: unknown = JSON.parse(rawItems)
    if (!parsedCommon || typeof parsedCommon !== "object" || Array.isArray(parsedCommon)) throw new Error("common")
    if (!Array.isArray(parsedItems)) throw new Error("items")
    common = parsedCommon as Record<string, unknown>
    items = parsedItems as BatchItem[]
  } catch {
    return NextResponse.json({ error: "بيانات الدفعة غير مكتملة أو بصيغة غير صحيحة." }, { status: 400 })
  }

  if (items.length < 2 || items.length > MAX_RECORDS) {
    return NextResponse.json({ error: `يجب أن تحتوي الدفعة على عمليتين على الأقل وبحد أقصى ${MAX_RECORDS} عملية.` }, { status: 422 })
  }

  const batchId = randomUUID()
  let attachmentCount = 0
  let totalSize = 0
  const perItemFiles: File[][] = items.map((_, index) => {
    const values = form.getAll(`item_${index}_attachments`)
    return values.filter((value): value is File => value instanceof File && value.size > 0)
  })
  for (const [index, files] of perItemFiles.entries()) {
    for (const file of files) {
      attachmentCount += 1
      totalSize += file.size
      if (attachmentCount > MAX_ATTACHMENTS) {
        return NextResponse.json({ error: `الحد الأقصى لمرفقات الدفعة كاملة هو ${MAX_ATTACHMENTS} ملفات.` }, { status: 422 })
      }
      if (file.size > MAX_FILE_SIZE || !ALLOWED_MIME_TYPES.has(file.type)) {
        return NextResponse.json({ error: `المرفق رقم ${index + 1} غير مدعوم. المسموح PDF أو JPG أو PNG وبحد أقصى 8 ميجابايت للملف.` }, { status: 422 })
      }
    }
  }
  if (totalSize > MAX_TOTAL_FILE_SIZE) {
    return NextResponse.json({ error: "إجمالي حجم مرفقات الدفعة يتجاوز 20 ميجابايت." }, { status: 422 })
  }

  const results: Array<{ id: string; operationNumber: string }> = []
  const warnings: string[] = []
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    const name = typeof item.name === "string" ? item.name.trim() : ""
    const phone = typeof item.phone === "string" ? item.phone.trim() : ""
    const gender = typeof item.gender === "string" ? item.gender.trim() : ""
    const village = typeof item.village === "string" ? item.village.trim() : ""
    if (name.length < 2 || !/^\d{9}$/.test(phone) || !gender || !village) {
      return NextResponse.json({
        error: `بيانات العملية رقم ${index + 1} غير مكتملة: الاسم والهاتف والجنس والقرية/الحي مطلوبة.`,
        created: results,
        partial: results.length > 0,
      }, { status: 422 })
    }
  }

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    const itemForm = new FormData()
    itemForm.append("payload", JSON.stringify({
      ...common,
      name: typeof item.name === "string" ? item.name.trim() : "",
      phone: typeof item.phone === "string" ? item.phone.trim() : "",
      gender: typeof item.gender === "string" ? item.gender.trim() : "",
      village: typeof item.village === "string" ? item.village.trim() : "",
      altPhone: typeof item.altPhone === "string" ? item.altPhone.trim() : "",
      email: typeof item.email === "string" ? item.email.trim() : "",
      capacity: typeof item.capacity === "string" && item.capacity.trim() ? item.capacity.trim() : common.capacity,
      entryType: "GROUP",
      batchId,
    }))
    for (const file of perItemFiles[index]) itemForm.append("attachments", file, file.name)
    const internalRequest = new Request(request.url, {
      method: "POST",
      headers: {
        cookie: request.headers.get("cookie") || "",
        origin: request.headers.get("origin") || new URL(request.url).origin,
      },
      body: itemForm,
    })
    const response = await createOperation(internalRequest)
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      return NextResponse.json({
        error: typeof payload.error === "string" ? payload.error : `تعذر حفظ العملية رقم ${index + 1}.`,
        failedIndex: index,
        created: results,
        partial: results.length > 0,
      }, { status: response.status })
    }
    if (typeof payload?.warning === "string" && payload.warning) warnings.push(payload.warning)
    if (!payload?.operation?.id || !payload?.operation?.operationNumber) {
      return NextResponse.json({ error: "لم يؤكد الخادم حفظ إحدى العمليات.", created: results, partial: true }, { status: 502 })
    }
    results.push({ id: payload.operation.id, operationNumber: payload.operation.operationNumber })
  }

  return NextResponse.json({ batchId, count: results.length, attachmentCount, warnings, operations: results }, { status: 201 })
}
