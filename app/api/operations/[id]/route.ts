import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { STATUS } from "@/lib/data/constants"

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
