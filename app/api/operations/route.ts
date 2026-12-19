import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_FILE_SIZE = 8 * 1024 * 1024
const MAX_TOTAL_FILE_SIZE = 20 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])

function textValue(value: unknown, max = 5000) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function branchConfig(branch: string) {
  return BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
}

function priorityValue(value: string) {
  if (value.includes("حرج")) return "CRITICAL"
  if (value.includes("عاجل")) return "URGENT"
  if (value.includes("عال")) return "HIGH"
  if (value.includes("منخفض")) return "LOW"
  return "MEDIUM"
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })

  const allowedRoles = [DATA_ENTRY_ROLE, COMPLAINTS_MANAGER_ROLE, SYSTEM_ADMIN_ROLE]
  if (!user.role || !allowedRoles.includes(user.role as (typeof allowedRoles)[number])) {
    return NextResponse.json({ error: "لا تملك صلاحية تسجيل العمليات." }, { status: 403 })
  }

  const branch = user.branch || (isSystemAdministrator(user) ? "الإدارة العامة" : "")
  if (!branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  const configuredBranch = branchConfig(branch)
  const branchNames = configuredBranch ? [configuredBranch.key, configuredBranch.name] : [branch]
  const allowedGovernorates = isSystemAdministrator(user)
    ? Array.from(new Set(Object.values(BRANCHES).filter(item => item.key !== "General").flatMap(item => item.provinces)))
    : (configuredBranch?.provinces || [])

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: "تعذر قراءة بيانات النموذج." }, { status: 400 })
  }

  let payload: Record<string, unknown>
  try {
    const raw = form.get("payload")
    if (typeof raw !== "string") throw new Error("missing")
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    payload = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "بيانات العملية غير مكتملة أو بصيغة غير صحيحة." }, { status: 400 })
  }

  const type = textValue(payload.type, 80)
  const channel = textValue(payload.channel, 120)
  const applicantName = textValue(payload.name, 200)
  const gender = textValue(payload.gender, 40)
  const phone = textValue(payload.phone, 30)
  const subject = textValue(payload.subject, 500)
  const description = textValue(payload.description, 10000)
  const governorate = textValue(payload.province, 100)
  const directorate = textValue(payload.directorate, 150)
  const subDistrict = textValue(payload.isolation, 150)
  const villageOrNeighborhood = textValue(payload.village, 200)

  const errors: Record<string, string> = {}
  if (!type || !channel) errors.type = "نوع العملية وقناة الاستقبال مطلوبان."
  if (applicantName.length < 2) errors.name = "اسم مقدم العملية مطلوب."
  if (!gender) errors.gender = "الجنس مطلوب."
  if (!textValue(payload.capacity, 100)) errors.capacity = "صفة مقدم العملية مطلوبة."
  if (!/^\d{9}$/.test(phone)) errors.phone = "رقم الهاتف يجب أن يتكون من 9 أرقام."
  if (!governorate || !allowedGovernorates.includes(governorate) || !directorate || !subDistrict || !villageOrNeighborhood) errors.location = "بيانات الموقع مطلوبة، ويجب أن تتبع المحافظة نطاق الفرع."
  if (subject.length < 3) errors.subject = "موضوع العملية مطلوب."
  if (description.length < 10) errors.description = "وصف العملية مطلوب."
  if (Object.keys(errors).length) {
    return NextResponse.json({ error: "يرجى تصحيح البيانات المطلوبة.", errors }, { status: 422 })
  }

  const candidates = [
    { stage: "RECEIPT", value: form.get("attachment1") },
    { stage: "INTERNAL_RESPONSE", value: form.get("attachment2") },
    { stage: "FINAL_CLOSING", value: form.get("attachment3") },
    ...form.getAll("attachments").map(value => ({ stage: "RECEIPT", value })),
  ]
  const files: Array<{ stage: string; value: File }> = []
  for (const entry of candidates) {
    if (entry.value instanceof File && entry.value.size > 0) files.push({ stage: entry.stage, value: entry.value })
  }
  if (files.length > 10) {
    return NextResponse.json({ error: "الحد الأقصى للمرفقات في العملية الواحدة هو 10 ملفات." }, { status: 422 })
  }

  let totalSize = 0
  for (const entry of files) {
    totalSize += entry.value.size
    if (entry.value.size > MAX_FILE_SIZE || !ALLOWED_MIME_TYPES.has(entry.value.type)) {
      return NextResponse.json({ error: "المرفقات المسموحة PDF أو JPG أو PNG، وبحد أقصى 8 ميجابايت لكل ملف." }, { status: 422 })
    }
  }
  if (totalSize > MAX_TOTAL_FILE_SIZE) {
    return NextResponse.json({ error: "إجمالي حجم المرفقات يتجاوز 20 ميجابايت." }, { status: 422 })
  }

  const projectNumber = textValue(payload.projectNo, 100)
  let projectName = textValue(payload.projectName, 500)
  let projectData: Record<string, unknown> = {}
  if (!projectNumber) {
    return NextResponse.json({ error: "اختيار مشروع معتمد إلزامي قبل حفظ العملية." }, { status: 422 })
  }
  if (projectNumber) {
    const project = await prisma.chmReferenceProject.findUnique({
      where: { projectNumber },
      select: { projectNumber: true, projectName: true, branch: true, active: true, data: true },
    })
    if (!project || !project.active) {
      return NextResponse.json({ error: "رقم المشروع غير موجود في سجل المشاريع المعتمد؛ لم تُحفظ العملية." }, { status: 422 })
    }
    if (project.branch && !branchNames.includes(project.branch) && !isSystemAdministrator(user)) {
      return NextResponse.json({ error: "المشروع لا يتبع فرع حسابك." }, { status: 403 })
    }
    projectName = project.projectName
    projectData = project.data && typeof project.data === "object" && !Array.isArray(project.data)
      ? project.data as Record<string, unknown>
      : {}
  }

  const minuteReference = textValue(payload.minuteId, 120)
  let minuteId: string | null = null
  if (channel === "صناديق الشكاوى" || channel === "صندوق الشكاوى") {
    if (!minuteReference) return NextResponse.json({ error: "اختيار محضر فتح معتمد إلزامي لعمليات صناديق الشكاوى." }, { status: 422 })
    const minute = await prisma.boxOpeningMinute.findFirst({
      where: {
        OR: [{ id: minuteReference }, { minuteNumber: minuteReference }],
        ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames } }),
      },
      select: { id: true, projectNumber: true, projectName: true },
    })
    if (!minute) return NextResponse.json({ error: "محضر الفتح غير موجود في السجل المعتمد لهذا الفرع؛ لم تُحفظ العملية." }, { status: 422 })
    minuteId = minute.id
    if (projectNumber && projectNumber !== minute.projectNumber) {
      return NextResponse.json({ error: "المشروع المحدد لا يطابق المشروع المرتبط بمحضر الفتح." }, { status: 422 })
    }
    projectName = minute.projectName
  }

  const operationNature = textValue(payload.operationNature, 20) || "جديدة"
  let duplicateTopicCount = 0
  if (["شكوى", "بلاغ"].includes(type)) {
    duplicateTopicCount = await prisma.complaintOperation.count({
      where: {
        branch,
        type,
        subject: { equals: subject, mode: "insensitive" },
      },
    })
  }
  if (!["جديدة", "مكررة"].includes(operationNature)) {
    return NextResponse.json({ error: "طبيعة العملية غير صحيحة." }, { status: 422 })
  }
  const parentOperationId = textValue(payload.parentOperationId, 100)
  const parentOperationNumber = textValue(payload.parentOperationNumber, 100)
  let parentOperation: {
    id: string; operationNumber: string; applicantName: string; phone: string;
    governorate: string | null; directorate: string | null; subDistrict: string | null;
    villageOrNeighborhood: string | null; projectNumber: string | null; projectName: string | null;
  } | null = null
  if (operationNature === "مكررة") {
    if (!parentOperationId || !parentOperationNumber) {
      return NextResponse.json({ error: "يجب تحديد العملية الرئيسة عند تسجيل عملية مكررة." }, { status: 422 })
    }
    parentOperation = await prisma.complaintOperation.findFirst({
      where: {
        id: parentOperationId,
        operationNumber: parentOperationNumber,
        ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames } }),
      },
      select: {
        id: true, operationNumber: true, applicantName: true, phone: true,
        governorate: true, directorate: true, subDistrict: true,
        villageOrNeighborhood: true, projectNumber: true, projectName: true,
      },
    })
    if (!parentOperation) return NextResponse.json({ error: "العملية الرئيسة غير موجودة ضمن نطاق صلاحياتك." }, { status: 404 })
    if ((parentOperation.projectNumber || "") !== projectNumber) {
      return NextResponse.json({ error: "يجب أن يتطابق مشروع العملية المكررة مع مشروع العملية الرئيسة." }, { status: 422 })
    }
  } else if (parentOperationId || parentOperationNumber) {
    return NextResponse.json({ error: "لا يجوز ربط عملية جديدة بعملية رئيسة." }, { status: 422 })
  }

  const storedApplicantName = parentOperation?.applicantName || applicantName
  const storedPhone = parentOperation?.phone || phone
  const storedGovernorate = parentOperation?.governorate || governorate
  const storedDirectorate = parentOperation?.directorate || directorate
  const storedSubDistrict = parentOperation?.subDistrict || subDistrict
  const storedVillage = parentOperation?.villageOrNeighborhood || villageOrNeighborhood
  const isPraise = type === "إطراء"
  const location = [storedGovernorate, storedDirectorate, storedSubDistrict, storedVillage].join(" - ")
  const additionalData = {
    ...payload,
    operationNature,
    parentOperationId: parentOperation?.id || null,
    parentOperationNumber: parentOperation?.operationNumber || null,
    capacity: textValue(payload.capacity, 100),
    accusedPerson: textValue(payload.accusedPerson, 300),
    sensitivity: textValue(payload.sensitivity, 100),
    referredTo: textValue(payload.referredTo, 200),
    internalReply: textValue(payload.internalReply, 10000),
    finalClosingText: textValue(payload.finalClosingText, 10000),
    closingChannel: textValue(payload.closingChannel, 120),
    replyMessage: textValue(payload.replyMessage, 10000),
    finalEvaluation: textValue(payload.finalEvaluation, 100),
    requiresAnalysis: textValue(payload.requiresAnalysis, 20),
    originalStageStatus: textValue(payload.status, 100),
    workflowStatus: user.role === DATA_ENTRY_ROLE ? "PENDING_BRANCH_REVIEW" : "APPROVED",
    originBranch: branch,
    submittedBy: user.id,
    submittedAt: new Date().toISOString(),
    entryType: payload.entryType === "GROUP" ? "جماعي" : "فردي",
    batchId: textValue(payload.batchId, 100) || null,
    projectFunder: String(projectData.funder || projectData.donor || projectData.funderName || projectData["الممول"] || ""),
    projectSector: String(projectData.sector || projectData.sectorMain || projectData.mainSector || projectData.sectorName || projectData["القطاع"] || projectData["القطاع الرئيسي"] || ""),
    savedAt: new Date().toISOString(),
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const operation = await tx.complaintOperation.create({
        data: {
          operationNumber: `CMP-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          type,
          status: isPraise ? "CLOSED" : "NEW",
          priority: priorityValue(textValue(payload.priority, 80)),
          channel,
          applicantName: storedApplicantName,
          gender,
          phone: storedPhone,
          secondaryPhone: textValue(payload.altPhone, 30) || null,
          citizenEmail: textValue(payload.email, 200) || null,
          applicantRole: textValue(payload.capacity, 100),
          defendant: textValue(payload.accusedPerson, 300) || null,
          governorate: storedGovernorate,
          directorate: storedDirectorate,
          subDistrict: storedSubDistrict,
          villageOrNeighborhood: storedVillage,
          location,
          subject,
          description,
          sensitivity: textValue(payload.sensitivity, 100) || null,
          primaryCategory: textValue(payload.mainClass, 200) || type,
          subCategory: textValue(payload.subClass, 200) || null,
          secondSubCategory: textValue(payload.subClass2, 200) || null,
          projectNumber: projectNumber || null,
          projectName: projectName || null,
          boxMinuteId: minuteId,
          assignedTo: textValue(payload.referredTo, 200) || null,
          internalNotes: textValue(payload.internalReply, 10000) || null,
          finalResponse: textValue(payload.finalClosingText, 10000) || null,
          responseChannels: textValue(payload.closingChannel, 120) || null,
          finalEvaluation: textValue(payload.finalEvaluation, 100) || (isPraise ? "محقة" : null),
          needsAnalysis: textValue(payload.requiresAnalysis, 20) || null,
          closedAt: isPraise ? new Date() : null,
          branch,
          createdById: user.id,
          additionalData: JSON.stringify(additionalData),
          responseMessage: textValue(payload.replyMessage, 10000) || null,
          minutesNo: minuteReference || null,
          attachments: {
            create: await Promise.all(files.map(async ({ stage, value }) => ({
              stage,
              fileName: value.name.slice(0, 255),
              mimeType: value.type,
              fileSize: value.size,
              fileContent: Buffer.from(await value.arrayBuffer()),
            }))),
          },
        },
        select: { id: true, operationNumber: true, status: true, createdAt: true },
      })
      await tx.auditLog.create({
        data: {
          operationId: operation.id,
          action: "CREATE",
          performedBy: user.name || user.username || user.id,
          details: JSON.stringify({
            message: `تسجيل عملية داخلية جديدة من فرع ${branch} عبر نموذج الإدخال ثلاثي المراحل.`,
            entryType: additionalData.entryType,
            batchId: additionalData.batchId,
            attachmentCount: files.length,
          }),
        },
      })
      return operation
    })
    const warning = duplicateTopicCount >= 3
      ? `تنبيه: يوجد بالفعل ${duplicateTopicCount} شكاوى/بلاغات بالموضوع نفسه في هذا الفرع؛ العملية الجديدة ستتجاوز الحد الإرشادي المعتاد (2–3).`
      : null
    return NextResponse.json({ operation: result, warning }, { status: 201 })
  } catch (error) {
    console.error("Internal operation creation failed", error)
    return NextResponse.json({ error: "تعذر حفظ العملية في قاعدة البيانات. لم يتم تأكيد الحفظ." }, { status: 500 })
  }
}
