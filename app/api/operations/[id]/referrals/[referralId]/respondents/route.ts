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

function text(value: unknown, max = 1000) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

async function getReferral(id: string, referralId: string, branch?: string, admin = false) {
  const operation = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], ...(admin ? {} : { branch }) },
    select: { id: true, branch: true, projectNumber: true, projectName: true },
  })
  if (!operation) return null
  const referral = await prisma.complaintReferral.findFirst({
    where: { id: referralId, operationId: operation.id, ...(admin ? {} : { branch }) },
    select: { id: true, operationId: true, branch: true },
  })
  return referral ? { operation, referral } : null
}

export async function POST(request: Request, { params }: RouteContext) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canManageBranchComplaints(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية إضافة معني بالرد." }, { status: 403 })
  }
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id, referralId } = await params
  const found = await getReferral(id, referralId, user.branch, isSystemAdministrator(user))
  if (!found) return NextResponse.json({ error: "الإحالة غير موجودة أو خارج نطاق فرعك." }, { status: 404 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "صيغة الطلب غير صحيحة." }, { status: 400 })
  }

  const name = text(body.name, 200)
  const email = text(body.email, 254)
  if (!name) return NextResponse.json({ error: "اسم المعني بالرد مطلوب." }, { status: 422 })
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "البريد الإلكتروني غير صحيح." }, { status: 422 })
  }

  const respondent = await prisma.$transaction(async (tx) => {
    const row = await tx.complaintReferralRespondent.create({
      data: {
        referralId: found.referral.id,
        name,
        email: email || null,
        branch: found.operation.branch,
        projectNumber: text(body.projectNumber, 100) || found.operation.projectNumber,
        projectName: text(body.projectName, 300) || found.operation.projectName,
        notes: text(body.notes, 2000) || null,
      },
    })
    await tx.auditLog.create({
      data: {
        operationId: found.operation.id,
        action: "REFERRAL_RESPONDENT_ADDED",
        performedBy: user.name,
        details: JSON.stringify({ referralId, respondentId: row.id, branch: found.operation.branch }),
      },
    })
    return row
  })

  return NextResponse.json({ success: true, respondent }, { status: 201 })
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canManageBranchComplaints(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية تعديل المعنيين بالرد." }, { status: 403 })
  }
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id, referralId } = await params
  const found = await getReferral(id, referralId, user.branch, isSystemAdministrator(user))
  if (!found) return NextResponse.json({ error: "الإحالة غير موجودة أو خارج نطاق فرعك." }, { status: 404 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "صيغة الطلب غير صحيحة." }, { status: 400 })
  }
  if (typeof body.respondentId !== "string" || typeof body.active !== "boolean") {
    return NextResponse.json({ error: "معرف المعني وحالة التكليف مطلوبان." }, { status: 422 })
  }

  const existing = await prisma.complaintReferralRespondent.findFirst({
    where: {
      id: body.respondentId,
      referralId: found.referral.id,
      ...(isSystemAdministrator(user) ? {} : { branch: user.branch }),
    },
    select: { id: true, active: true, updatedAt: true },
  })
  if (!existing) return NextResponse.json({ error: "سجل المعني غير موجود." }, { status: 404 })

  const updated = await prisma.$transaction(async (tx) => {
    const claim = await tx.complaintReferralRespondent.updateMany({
      where: { id: existing.id, active: existing.active, updatedAt: existing.updatedAt },
      data: { active: body.active as boolean },
    })
    if (claim.count !== 1) return null
    const row = await tx.complaintReferralRespondent.findUniqueOrThrow({ where: { id: existing.id } })
    await tx.auditLog.create({
      data: {
        operationId: found.operation.id,
        action: "REFERRAL_RESPONDENT_STATUS_CHANGED",
        performedBy: user.name,
        details: JSON.stringify({
          referralId,
          respondentId: row.id,
          before: { active: existing.active },
          after: { active: row.active },
          branch: found.operation.branch,
        }),
      },
    })
    return row
  })

  if (!updated) return NextResponse.json({ error: "تغير تكليف المعني أثناء التحديث؛ حدّث الصفحة ثم أعد المحاولة." }, { status: 409 })
  return NextResponse.json({ success: true, respondent: updated })
}
