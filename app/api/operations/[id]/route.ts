import { NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { canManageBranchComplaints, getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { MESSAGE_CHANNELS, RESPONSE_CHANNELS, STATUS } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function parseAdditionalData(value: string | null) {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {}
  } catch {
    return {}
  }
}

function displayStatus(value: string) {
  if (value === "CLOSED" || value === "RESOLVED") return STATUS.CLOSED
  if (value === "IN_PROGRESS") return STATUS.PROCESSING
  if (value === "WAITING" || value === "PENDING") return STATUS.WAITING
  if (value === "RECEIVED") return STATUS.RECEIVED
  return STATUS.NEW
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id } = await params
  const operation = await prisma.complaintOperation.findFirst({
    where: {
      OR: [{ id }, { operationNumber: id }],
      ...(isSystemAdministrator(user) ? {} : { branch: user.branch }),
    },
    include: {
      attachments: {
        select: { id: true, stage: true, fileName: true, mimeType: true, fileSize: true, createdAt: true },
      },
    },
  })

  if (!operation) {
    return NextResponse.json({ error: "العملية غير موجودة أو لا تملك صلاحية عرضها." }, { status: 404 })
  }

  const extra = parseAdditionalData(operation.additionalData)
  const op = {
    id: operation.id,
    operationNo: operation.operationNumber,
    type: operation.type,
    status: displayStatus(operation.status),
    branch: operation.branch,
    workflowStatus: String(extra.workflowStatus ?? "APPROVED"),
    reviewNote: String(extra.reviewNote ?? ""),
    additionalData: extra,
    createdById: operation.createdById,
    channel: operation.channel,
    phone: operation.phone,
    altPhone: operation.secondaryPhone ?? "",
    email: operation.citizenEmail ?? "",
    accusedPerson: operation.defendant ?? "",
    name: operation.applicantName,
    gender: operation.gender,
    capacity: operation.applicantRole ?? "",
    province: operation.governorate ?? "",
    directorate: operation.directorate ?? "",
    isolation: operation.subDistrict ?? "",
    village: operation.villageOrNeighborhood ?? "",
    subject: operation.subject,
    description: operation.description,
    attachments: operation.attachments.map((item) => item.fileName),
    attachmentRecords: operation.attachments.map((item) => ({ id: item.id, stage: item.stage, fileName: item.fileName, mimeType: item.mimeType, fileSize: item.fileSize, createdAt: item.createdAt.toISOString() })),
    against: operation.defendant ?? "",
    mainClass: operation.primaryCategory ?? "",
    subClass: operation.subCategory ?? "",
    subClass2: operation.secondSubCategory ?? "",
    sensitivity: operation.sensitivity ?? "",
    projectNo: operation.projectNumber ?? "",
    projectNumber: operation.projectNumber ?? "",
    projectName: operation.projectName ?? "",
    minutesNo: operation.minutesNo ?? "",
    priority: operation.priority,
    referredTo: String(extra.referredTo ?? ""),
    internalReply: String(extra.internalReply ?? ""),
    finalClosingText: String(extra.finalClosingText ?? ""),
    closingChannel: String(extra.closingChannel ?? ""),
    replyMessage: operation.responseMessage ?? String(extra.replyMessage ?? ""),
    finalEvaluation: operation.finalEvaluation ?? String(extra.finalEvaluation ?? ""),
    requiresAnalysis: operation.needsAnalysis ?? String(extra.requiresAnalysis ?? ""),
    officerReply: String(extra.internalReply ?? ""),
    responder: String(extra.responder ?? ""),
    closure: String(extra.finalClosingText ?? ""),
    replyChannels: Array.isArray(extra.replyChannels) ? extra.replyChannels.filter((item): item is string => typeof item === "string") : [],
    message: operation.responseMessage ?? String(extra.replyMessage ?? ""),
    evaluation: operation.finalEvaluation ?? String(extra.finalEvaluation ?? ""),
    needsAnalysis: operation.needsAnalysis ?? "",
    createdAt: operation.createdAt.toISOString(),
    updatedAt: operation.updatedAt.toISOString(),
  }

  return NextResponse.json({ operation: op })
}


function textField(value: unknown, maxLength = 10000) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : undefined
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canManageBranchComplaints(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية معالجة هذه العملية." }, { status: 403 })
  }
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  let body: Record<string, unknown>
  let closingFile: File | null = null
  try {
    if ((request.headers.get("content-type") || "").includes("multipart/form-data")) {
      const form = await request.formData()
      const raw = form.get("payload")
      if (typeof raw !== "string") throw new Error("payload missing")
      const parsed: unknown = JSON.parse(raw)
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("payload invalid")
      body = parsed as Record<string, unknown>
      const candidate = form.get("attachment3")
      closingFile = candidate instanceof File && candidate.size > 0 ? candidate : null
    } else {
      body = await request.json()
    }
  } catch {
    return NextResponse.json({ error: "صيغة الطلب غير صحيحة." }, { status: 400 })
  }

  const { id } = await params
  const branchFilter = isSystemAdministrator(user) ? {} : { branch: user.branch }
  const existing = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], ...branchFilter },
    select: {
      id: true, additionalData: true, status: true, branch: true, updatedAt: true,
      attachments: { where: { stage: "FINAL_CLOSING" }, select: { id: true }, take: 1 },
    },
  })
  if (!existing) return NextResponse.json({ error: "العملية غير موجودة أو خارج نطاق فرعك." }, { status: 404 })

  const allowedStatuses: Record<string, string> = {
    [STATUS.RECEIVED]: "RECEIVED",
    [STATUS.NEW]: "NEW",
    [STATUS.PROCESSING]: "IN_PROGRESS",
    [STATUS.WAITING]: "WAITING",
    [STATUS.CLOSED]: "CLOSED",
  }
  if (body.status !== undefined && (typeof body.status !== "string" || !allowedStatuses[body.status])) {
    return NextResponse.json({ error: "حالة العملية غير صحيحة." }, { status: 422 })
  }

  const additionalData = parseAdditionalData(existing.additionalData)
  const nextAdditionalData = { ...additionalData }
  const fields = ["responder", "internalReply", "finalClosingText", "closingChannel", "replyMessage", "finalEvaluation", "requiresAnalysis"]
  for (const field of fields) {
    if (body[field] !== undefined) {
      const value = textField(body[field])
      if (value !== undefined) nextAdditionalData[field] = value
    }
  }
  if (body.replyChannels !== undefined) {
    if (
      !Array.isArray(body.replyChannels) ||
      body.replyChannels.some((value) => typeof value !== "string" || !RESPONSE_CHANNELS.includes(value as (typeof RESPONSE_CHANNELS)[number]))
    ) {
      return NextResponse.json({ error: "قنوات الرد غير صحيحة." }, { status: 422 })
    }
    nextAdditionalData.replyChannels = body.replyChannels
  }

  const data: Prisma.ComplaintOperationUpdateManyMutationInput = {}
  let closingAttachmentData: { stage: string; fileName: string; mimeType: string; fileSize: number; fileContent: Uint8Array<ArrayBuffer> } | null = null
  if (body.status === STATUS.CLOSED) {
    const pendingReferrals = await prisma.complaintReferral.count({
      where: {
        operationId: existing.id,
        status: { in: ["PENDING", "RESPONDED"] },
        ...(isSystemAdministrator(user) ? {} : { branch: user.branch }),
      },
    })
    if (pendingReferrals > 0) {
      return NextResponse.json({
        error: "لا يمكن إغلاق العملية قبل مراجعة واعتماد جميع الإحالات؛ توجد إحالة بانتظار الرد أو بانتظار اعتماد مسؤول الشكاوى.",
        pendingReferrals,
      }, { status: 409 })
    }
    if (!closingFile && existing.attachments.length === 0) {
      return NextResponse.json({ error: "لا يمكن إغلاق العملية دون إرفاق مستند الإغلاق." }, { status: 422 })
    }
    if (closingFile) {
      const allowedMime = new Set(["application/pdf", "image/jpeg", "image/png"])
      if (closingFile.size > 4 * 1024 * 1024 || !allowedMime.has(closingFile.type)) {
        return NextResponse.json({ error: "مرفق الإغلاق يجب أن يكون PDF أو JPG أو PNG وبحد أقصى 4 ميجابايت." }, { status: 422 })
      }
      const bytes = Buffer.from(await closingFile.arrayBuffer())
      const validPdf = closingFile.type === "application/pdf" && bytes.subarray(0, 5).toString("ascii") === "%PDF-"
      const validJpeg = closingFile.type === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      const validPng = closingFile.type === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      if (!validPdf && !validJpeg && !validPng) return NextResponse.json({ error: "محتوى مرفق الإغلاق لا يطابق نوع الملف." }, { status: 415 })
      const fileContent = new Uint8Array(bytes.byteLength)
      fileContent.set(bytes)
      closingAttachmentData = {
        stage: "FINAL_CLOSING",
        fileName: closingFile.name.replace(/[/\\\\\\r\\n\\0]/g, "_").slice(0, 255) || "closing-document",
        mimeType: closingFile.type,
        fileSize: closingFile.size,
        fileContent,
      }
    }
  }
  if (body.status !== undefined) data.status = allowedStatuses[String(body.status)]
  if (body.mainClass !== undefined) data.primaryCategory = textField(body.mainClass, 200) ?? ""
  if (body.subClass !== undefined) data.subCategory = textField(body.subClass, 200) ?? ""
  if (body.sensitivity !== undefined) data.sensitivity = textField(body.sensitivity, 100) || null
  if (body.minutesNo !== undefined) data.minutesNo = textField(body.minutesNo, 120) || null
  if (body.finalEvaluation !== undefined) data.finalEvaluation = textField(body.finalEvaluation, 100) || null
  if (body.requiresAnalysis !== undefined) data.needsAnalysis = textField(body.requiresAnalysis, 20) || null
  if (body.replyMessage !== undefined) data.responseMessage = textField(body.replyMessage) || null
  if (body.replyChannels !== undefined) data.responseChannels = (body.replyChannels as string[]).join("، ")
  data.additionalData = JSON.stringify(nextAdditionalData)
  if (body.status === STATUS.CLOSED) {
    const closingText = textField(nextAdditionalData.finalClosingText)
    const channels = Array.isArray(nextAdditionalData.replyChannels)
      ? nextAdditionalData.replyChannels.filter((value): value is string => typeof value === "string")
      : []
    const replyMessage = textField(body.replyMessage) ?? textField(nextAdditionalData.replyMessage)
    if (!closingText) {
      return NextResponse.json({ error: "لا يمكن إغلاق العملية دون ملخص الإجراء المتخذ." }, { status: 422 })
    }
    if (channels.length === 0) {
      return NextResponse.json({ error: "لا يمكن إغلاق العملية دون تحديد قناة رد واحدة على الأقل." }, { status: 422 })
    }
    if (channels.some((channel) => MESSAGE_CHANNELS.includes(channel)) && !replyMessage) {
      return NextResponse.json({ error: "قناة الرد المختارة تتطلب نص رسالة." }, { status: 422 })
    }
    data.closedAt = new Date()
  } else if (body.status !== undefined && existing.status === "CLOSED") {
    data.closedAt = null
  }

  const updated = await prisma.$transaction(async (tx) => {
    const claimed = await tx.complaintOperation.updateMany({
      where: {
        id: existing.id,
        updatedAt: existing.updatedAt,
        status: existing.status,
        additionalData: existing.additionalData,
      },
      data,
    })
    if (claimed.count !== 1) return null

    if (closingAttachmentData) {
      await tx.complaintOperationAttachment.create({
        data: { ...closingAttachmentData, operationId: existing.id },
      })
    }

    const row = await tx.complaintOperation.findUnique({ where: { id: existing.id } })
    if (!row) throw new Error("Updated complaint operation could not be reloaded")

    await tx.auditLog.create({
      data: {
        operationId: row.id,
        action: "PROCESSING_UPDATE",
        performedBy: user.name,
        details: JSON.stringify({
          fields: Object.keys(body).filter((key) => key !== "id"),
          branch: existing.branch,
          before: { status: existing.status },
          after: { status: row.status },
        }),
      },
    })
    return row
  })

  if (!updated) {
    return NextResponse.json({
      error: "تغيرت بيانات العملية بواسطة مستخدم آخر. أعد تحميلها ثم حاول مجدداً.",
    }, { status: 409 })
  }

  return NextResponse.json({
    success: true,
    operation: { id: updated.id, operationNo: updated.operationNumber, status: updated.status, updatedAt: updated.updatedAt.toISOString() },
  })
}
