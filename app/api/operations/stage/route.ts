import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_FILE_SIZE = 8 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])
const text = (value: unknown, max = 10000) => typeof value === "string" ? value.trim().slice(0, max) : ""
const branchConfig = (branch: string) => BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)

async function readPayload(form: FormData) {
  const raw = form.get("payload")
  if (typeof raw !== "string") throw new Error("بيانات المرحلة غير موجودة.")
  const value: unknown = JSON.parse(raw)
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("بيانات المرحلة غير صحيحة.")
  return value as Record<string, unknown>
}

async function uploadedFile(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || value.size === 0) return null
  if (value.size > MAX_FILE_SIZE || !ALLOWED_MIME_TYPES.has(value.type)) {
    throw new Error("المرفق يجب أن يكون PDF أو JPG أو PNG وبحد أقصى 8 ميجابايت.")
  }
  const signature = Buffer.from(await value.slice(0, 8).arrayBuffer())
  const validPdf = value.type === "application/pdf" && signature.subarray(0, 5).toString("ascii") === "%PDF-"
  const validJpeg = value.type === "image/jpeg" && signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
  const validPng = value.type === "image/png" && signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  if (!validPdf && !validJpeg && !validPng) throw new Error("محتوى المرفق لا يطابق نوع الملف المعلن.")
  return value
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (![DATA_ENTRY_ROLE, COMPLAINTS_MANAGER_ROLE, SYSTEM_ADMIN_ROLE].includes(user.role as never)) {
    return NextResponse.json({ error: "لا تملك صلاحية حفظ مراحل العمليات." }, { status: 403 })
  }
  const branch = user.branch || (isSystemAdministrator(user) ? "الإدارة العامة" : "")
  const configured = branchConfig(branch)
  if (!branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  let form: FormData
  let payload: Record<string, unknown>
  try {
    form = await request.formData()
    payload = await readPayload(form)
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر قراءة بيانات المرحلة." }, { status: 400 })
  }

  const stage = text(payload.stage, 30)
  const operationId = text(payload.operationId, 100)
  const applicantName = text(payload.name, 200)
  const phone = text(payload.phone, 30)
  const type = text(payload.type, 80)
  const channel = text(payload.channel, 120)
  const subject = text(payload.subject, 500)
  const description = text(payload.description, 10000)
  const governorate = text(payload.province, 100)
  const directorate = text(payload.directorate, 150)
  const subDistrict = text(payload.isolation, 150)
  const village = text(payload.village, 200)
  const isAdmin = isSystemAdministrator(user)
  const allowedGovernorates = isAdmin
    ? Array.from(new Set(Object.values(BRANCHES).filter(item => item.key !== "General").flatMap(item => item.provinces)))
    : (configured?.provinces || [])

  if (stage === "RECEIPT") {
    const errors = [
      !type && "نوع العملية مطلوب.",
      !channel && "قناة الاستقبال مطلوبة.",
      applicantName.length < 2 && "اسم مقدم العملية مطلوب.",
      !text(payload.gender, 40) && "الجنس مطلوب.",
      !text(payload.capacity, 100) && "صفة مقدم العملية مطلوبة.",
      !/^\d{9}$/.test(phone) && "رقم الهاتف يجب أن يتكون من 9 أرقام.",
      (!governorate || !allowedGovernorates.includes(governorate)) && "المحافظة لا تتبع نطاق الفرع.",
      !directorate && "المديرية مطلوبة.",
      !subDistrict && "العزلة مطلوبة.",
      !village && "القرية/الحي مطلوب.",
      subject.length < 3 && "موضوع العملية مطلوب.",
      description.length < 10 && "ملخص العملية مطلوب.",
    ].filter(Boolean)
    if (errors.length) return NextResponse.json({ error: errors.join(" ") }, { status: 422 })
    const file = await uploadedFile(form.get("attachment1"))
    if (["شكوى", "بلاغ"].includes(type) && !file) return NextResponse.json({ error: "أرفق مستند الاستقبال للشكاوى والبلاغات قبل حفظ المرحلة الأولى." }, { status: 422 })
    const operation = await prisma.$transaction(async tx => {
      const row = await tx.complaintOperation.create({
        data: {
          operationNumber: `CMP-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          type, status: "NEW", priority: "MEDIUM", channel,
          applicantName, gender: text(payload.gender, 40), phone,
          secondaryPhone: text(payload.altPhone, 30) || null,
          citizenEmail: text(payload.email, 200) || null,
          applicantRole: text(payload.capacity, 100) || null,
          defendant: text(payload.accusedPerson, 300) || null,
          governorate, directorate, subDistrict, villageOrNeighborhood: village,
          location: [governorate, directorate, subDistrict, village].join(" - "),
          subject, description, branch, createdById: user.id,
          additionalData: JSON.stringify({
            ...payload, stage1Saved: true, stage2Saved: false, stage3Saved: false,
            workflowStatus: user.role === DATA_ENTRY_ROLE ? "PENDING_BRANCH_REVIEW" : "APPROVED",
            originBranch: branch, submittedBy: user.id, savedAt: new Date().toISOString(),
          }),
          ...(file ? { attachments: { create: [{ stage: "RECEIPT", fileName: file.name.slice(0,255), mimeType: file.type, fileSize: file.size, fileContent: Buffer.from(await file.arrayBuffer()) }] } } : {}),
        },
        select: { id: true, operationNumber: true, status: true },
      })
      await tx.auditLog.create({ data: { operationId: row.id, action: "STAGE_1_SAVE", performedBy: user.name || user.id, details: JSON.stringify({ stage: "RECEIPT", attachment: Boolean(file) }) } })
      return row
    })
    return NextResponse.json({ operation, savedStage: 1 }, { status: 201 })
  }

  if (!operationId) return NextResponse.json({ error: "رقم العملية مطلوب لاستكمال المراحل." }, { status: 422 })
  const existing = await prisma.complaintOperation.findFirst({
    where: { id: operationId, ...(isAdmin ? {} : { branch }) },
    select: { id: true, operationNumber: true, additionalData: true, status: true, createdById: true, branch: true },
  })
  if (!existing) return NextResponse.json({ error: "العملية غير موجودة أو خارج نطاق فرعك." }, { status: 404 })
  if (user.role === DATA_ENTRY_ROLE && existing.createdById !== user.id) return NextResponse.json({ error: "يمكنك استكمال العمليات التي سجلتها فقط." }, { status: 403 })
  let extra: Record<string, unknown> = {}
  try { const parsed = existing.additionalData ? JSON.parse(existing.additionalData) : {}; if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) extra = parsed } catch {}

  if (stage === "CLASSIFICATION") {
    if (extra.stage1Saved !== true) return NextResponse.json({ error: "يجب حفظ المرحلة الأولى قبل التصنيف والمعالجة." }, { status: 409 })
    if (existing.status === "CLOSED") return NextResponse.json({ error: "العملية مغلقة ولا يمكن تعديل مرحلتها الثانية." }, { status: 409 })
    const projectNumber = text(payload.projectNo, 100)
    if (!projectNumber) return NextResponse.json({ error: "اختيار مشروع معتمد إلزامي." }, { status: 422 })
    const project = await prisma.chmReferenceProject.findUnique({ where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, active: true } })
    if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود في المرجع المعتمد." }, { status: 422 })
    if (project.branch && project.branch !== branch && !isAdmin) return NextResponse.json({ error: "المشروع لا يتبع فرع حسابك." }, { status: 403 })
    if (!["استعلام", "مقترح", "طلب", "إطراء"].includes(text(payload.type, 80))) {
      if (!text(payload.mainClass, 200) || !text(payload.subClass, 200) || !text(payload.subClass2, 200)) {
        return NextResponse.json({ error: "التصنيفات الثلاثة مطلوبة للشكاوى والبلاغات." }, { status: 422 })
      }
      if (!text(payload.internalReply)) return NextResponse.json({ error: "الرد الداخلي مطلوب قبل حفظ المعالجة." }, { status: 422 })
    }
    let minuteId: string | null = null
    if (["صناديق الشكاوى", "صندوق الشكاوى"].includes(text(payload.channel, 120))) {
      const minuteRef = text(payload.minuteId, 120)
      if (!minuteRef) return NextResponse.json({ error: "اختر محضر فتح معتمداً لقناة صناديق الشكاوى." }, { status: 422 })
      const minute = await prisma.boxOpeningMinute.findFirst({
        where: { OR: [{ id: minuteRef }, { minuteNumber: minuteRef }], ...(isAdmin ? {} : { branch }) },
        select: { id: true, projectNumber: true, projectName: true },
      })
      if (!minute) return NextResponse.json({ error: "محضر الفتح غير موجود أو خارج نطاق الفرع." }, { status: 422 })
      if (minute.projectNumber !== projectNumber) return NextResponse.json({ error: "المشروع لا يطابق المشروع المرتبط بمحضر الفتح." }, { status: 422 })
      minuteId = minute.id
    }
    const file = await uploadedFile(form.get("attachment2"))
    const updated = await prisma.$transaction(async tx => {
      const row = await tx.complaintOperation.update({
        where: { id: existing.id },
        data: {
          projectNumber, projectName: project.projectName,
          primaryCategory: text(payload.mainClass, 200), subCategory: text(payload.subClass, 200) || null,
          secondSubCategory: text(payload.subClass2, 200) || null,
          sensitivity: text(payload.sensitivity, 100) || null,
          priority: text(payload.priority, 100).includes("عال") ? "HIGH" : text(payload.priority, 100).includes("منخفض") ? "LOW" : "MEDIUM",
          assignedTo: text(payload.referredTo, 200) || null,
          internalNotes: text(payload.internalReply) || null,
          minutesNo: text(payload.minuteId, 120) || null,
          boxMinuteId: minuteId,
          status: text(payload.type, 80) === "إطراء" ? "CLOSED" : existing.status,
          closedAt: text(payload.type, 80) === "إطراء" ? new Date() : undefined,
          additionalData: JSON.stringify({ ...extra, ...payload, stage1Saved: true, stage2Saved: true, stage2SavedAt: new Date().toISOString() }),
          ...(file ? { attachments: { create: [{ stage: "INTERNAL_RESPONSE", fileName: file.name.slice(0,255), mimeType: file.type, fileSize: file.size, fileContent: Buffer.from(await file.arrayBuffer()) }] } } : {}),
        },
        select: { id: true, operationNumber: true, status: true },
      })
      await tx.auditLog.create({ data: { operationId: row.id, action: "STAGE_2_SAVE", performedBy: user.name || user.id, details: JSON.stringify({ stage: "CLASSIFICATION", attachment: Boolean(file) }) } })
      return row
    })
    return NextResponse.json({ operation: updated, savedStage: 2 })
  }

  if (stage === "CLOSING") {
    if (extra.stage2Saved !== true) return NextResponse.json({ error: "يجب حفظ المرحلة الثانية قبل الإغلاق." }, { status: 409 })
    if (existing.status === "CLOSED") return NextResponse.json({ error: "العملية مغلقة بالفعل." }, { status: 409 })
    const closingText = text(payload.finalClosingText)
    const channel = text(payload.closingChannel, 120)
    const file = await uploadedFile(form.get("attachment3"))
    if (!closingText) return NextResponse.json({ error: "نص الرد النهائي/الإغلاق مطلوب." }, { status: 422 })
    if (!file) return NextResponse.json({ error: "لا يمكن إغلاق العملية دون إرفاق مستند الإغلاق." }, { status: 422 })
    if (!text(payload.finalEvaluation, 100)) return NextResponse.json({ error: "التقييم النهائي مطلوب." }, { status: 422 })
    const updated = await prisma.$transaction(async tx => {
      const row = await tx.complaintOperation.update({
        where: { id: existing.id },
        data: {
          status: "CLOSED", closedAt: new Date(), finalResponse: closingText,
          responseChannels: channel || null, responseMessage: text(payload.replyMessage) || null,
          finalEvaluation: text(payload.finalEvaluation, 100),
          needsAnalysis: text(payload.requiresAnalysis, 20) || null,
          additionalData: JSON.stringify({ ...extra, ...payload, stage1Saved: true, stage2Saved: true, stage3Saved: true, stage3SavedAt: new Date().toISOString() }),
          attachments: { create: [{ stage: "FINAL_CLOSING", fileName: file.name.slice(0,255), mimeType: file.type, fileSize: file.size, fileContent: Buffer.from(await file.arrayBuffer()) }] },
        },
        select: { id: true, operationNumber: true, status: true },
      })
      await tx.auditLog.create({ data: { operationId: row.id, action: "STAGE_3_CLOSE", performedBy: user.name || user.id, details: JSON.stringify({ stage: "CLOSING", attachment: true }) } })
      return row
    })
    return NextResponse.json({ operation: updated, savedStage: 3 })
  }

  return NextResponse.json({ error: "المرحلة المطلوبة غير معروفة." }, { status: 422 })
}
