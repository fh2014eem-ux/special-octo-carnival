import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  canManageBranchComplaints,
  getAuthenticatedUser,
  isSystemAdministrator,
} from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type RouteContext = { params: Promise<{ id: string; referralId: string }> }

function cleanText(value: unknown, max = 4000) {
  return typeof value === "string" ? value.trim().slice(0, max) : undefined
}

function parseDate(value: unknown) {
  if (value === null || value === "") return null
  if (typeof value !== "string") return undefined
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canManageBranchComplaints(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية تحديث الإحالة." }, { status: 403 })
  }
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id, referralId } = await params
  const branchFilter = isSystemAdministrator(user) ? {} : { branch: user.branch }
  const operation = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], ...branchFilter },
    select: { id: true, branch: true },
  })
  if (!operation) {
    return NextResponse.json({ error: "العملية غير موجودة أو خارج نطاق فرعك." }, { status: 404 })
  }

  const existing = await prisma.complaintReferral.findFirst({
    where: { id: referralId, operationId: operation.id, ...(isSystemAdministrator(user) ? {} : { branch: user.branch }) },
    select: { id: true, status: true, responseSummary: true, respondedAt: true, branch: true, recipientUserId: true, updatedAt: true },
  })
  if (!existing) {
    return NextResponse.json({ error: "الإحالة غير موجودة أو خارج نطاق فرعك." }, { status: 404 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "صيغة الطلب غير صحيحة." }, { status: 400 })
  }

  const allowedStatuses = ["APPROVED", "CANCELLED"] as const
  if (body.status !== undefined && (typeof body.status !== "string" || !allowedStatuses.includes(body.status as typeof allowedStatuses[number]))) {
    return NextResponse.json({ error: "حالة الإحالة غير صحيحة." }, { status: 422 })
  }

  const data: {
    status?: string
    respondedAt?: Date | null
    responseSummary?: string | null
    decision?: string | null
    responseNotes?: string | null
    dueAt?: Date | null
  } = {}

  if (body.status !== undefined) data.status = String(body.status)
  if (body.responseSummary !== undefined) data.responseSummary = cleanText(body.responseSummary) || null
  if (body.decision !== undefined) data.decision = cleanText(body.decision, 1000) || null
  if (body.responseNotes !== undefined) data.responseNotes = cleanText(body.responseNotes) || null
  if (body.dueAt !== undefined) {
    const dueAt = parseDate(body.dueAt)
    if (dueAt === undefined) return NextResponse.json({ error: "تاريخ استحقاق الرد غير صحيح." }, { status: 422 })
    data.dueAt = dueAt
  }
  if (body.respondedAt !== undefined) {
    const respondedAt = parseDate(body.respondedAt)
    if (respondedAt === undefined) return NextResponse.json({ error: "تاريخ الرد غير صحيح." }, { status: 422 })
    data.respondedAt = respondedAt
  }

  if (data.status === "APPROVED") {
    if (existing.status !== "RESPONDED") {
      return NextResponse.json({ error: "لا يمكن اعتماد الإحالة قبل إرسال الموظف رده." }, { status: 409 })
    }
    if (!existing.responseSummary?.trim()) {
      return NextResponse.json({ error: "لا يمكن اعتماد الإحالة دون وجود رد مسجل من الموظف." }, { status: 422 })
    }
  } else if (data.status === "CANCELLED" && existing.status === "APPROVED") {
    return NextResponse.json({ error: "لا يمكن إلغاء إحالة سبق اعتماد ردها." }, { status: 409 })
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "لم يتم إرسال أي حقول للتحديث." }, { status: 422 })
  }

  const updated = await prisma.$transaction(async (tx) => {
    const claim = await tx.complaintReferral.updateMany({
      where: { id: existing.id, updatedAt: existing.updatedAt },
      data,
    })
    if (claim.count !== 1) return null
    const row = await tx.complaintReferral.findUniqueOrThrow({ where: { id: existing.id } })
    await tx.auditLog.create({
      data: {
        operationId: operation.id,
        action: data.status === "APPROVED" ? "REFERRAL_RESPONSE_APPROVED" : "REFERRAL_UPDATED",
        performedBy: user.name,
        details: JSON.stringify({
          referralId: row.id,
          fields: Object.keys(data),
          branch: existing.branch,
          reviewerUserId: user.id,
          reviewerName: user.name,
          before: { status: existing.status, respondedAt: existing.respondedAt?.toISOString() ?? null },
          after: { status: row.status, respondedAt: row.respondedAt?.toISOString() ?? null },
        }),
      },
    })
    return row
  })

  if (!updated) return NextResponse.json({ error: "تغيرت بيانات الإحالة أثناء التحديث؛ حدّث الصفحة ثم أعد المحاولة." }, { status: 409 })

  return NextResponse.json({
    success: true,
    referral: {
      id: updated.id,
      referralNumber: updated.referralNumber,
      status: updated.status,
      respondedAt: updated.respondedAt?.toISOString() ?? null,
      responseSummary: updated.responseSummary,
      decision: updated.decision,
      responseNotes: updated.responseNotes,
      dueAt: updated.dueAt?.toISOString() ?? null,
    },
  })
}
