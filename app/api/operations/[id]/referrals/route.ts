import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  canManageBranchComplaints,
  getAuthenticatedUser,
  isSystemAdministrator,
} from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type RouteContext = { params: Promise<{ id: string }> }

function cleanText(value: unknown, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function parseDate(value: unknown) {
  if (value === undefined || value === null || value === "") return null
  if (typeof value !== "string") return undefined
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed
}

async function findOperation(id: string, user: NonNullable<Awaited<ReturnType<typeof getAuthenticatedUser>>>) {
  if (!isSystemAdministrator(user) && !user.branch) return null
  return prisma.complaintOperation.findFirst({
    where: {
      OR: [{ id }, { operationNumber: id }],
      ...(isSystemAdministrator(user) ? {} : { branch: user.branch }),
    },
    select: { id: true, operationNumber: true, branch: true, projectNumber: true, projectName: true },
  })
}

export async function GET(_request: Request, { params }: RouteContext) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })

  const { id } = await params
  const operation = await findOperation(id, user)
  if (!operation) {
    return NextResponse.json({ error: "العملية غير موجودة أو خارج نطاق فرعك." }, { status: 404 })
  }

  const referrals = await prisma.complaintReferral.findMany({
    where: {
      operationId: operation.id,
      ...(isSystemAdministrator(user) ? {} : { branch: user.branch }),
    },
    orderBy: [{ referralNumber: "desc" }],
    include: {
      recipient: { select: { id: true, name: true, username: true, role: true } },
      respondents: { orderBy: [{ assignedAt: "asc" }] },
      attachments: {
        select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
    },
  })

  return NextResponse.json({
    referrals: referrals.map((item) => ({
      ...item,
      referredAt: item.referredAt.toISOString(),
      dueAt: item.dueAt?.toISOString() ?? null,
      respondedAt: item.respondedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      respondents: item.respondents.map((person) => ({
        ...person,
        assignedAt: person.assignedAt.toISOString(),
        lastReferredAt: person.lastReferredAt?.toISOString() ?? null,
        createdAt: person.createdAt.toISOString(),
        updatedAt: person.updatedAt.toISOString(),
      })),
      attachments: item.attachments.map((file) => ({
        ...file,
        createdAt: file.createdAt.toISOString(),
      })),
    })),
  })
}

export async function POST(request: Request, { params }: RouteContext) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  const { id } = await params
  const operation = await prisma.complaintOperation.findFirst({
    where: {
      OR: [{ id }, { operationNumber: id }],
      ...(isSystemAdministrator(user) ? {} : { branch: user.branch || "__NO_BRANCH__" }),
    },
    select: { id: true, operationNumber: true, branch: true, projectNumber: true, projectName: true, createdById: true },
  })
  if (!operation) {
    return NextResponse.json({ error: "العملية غير موجودة أو خارج نطاق فرعك." }, { status: 404 })
  }
  if (!canManageBranchComplaints(user) && operation.createdById !== user.id) {
    return NextResponse.json({ error: "لا تملك صلاحية إحالة هذه العملية." }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "صيغة الطلب غير صحيحة." }, { status: 400 })
  }

  const referredTo = cleanText(body.referredTo, 300)
  const reason = cleanText(body.reason, 4000)
  const recipientUserId = cleanText(body.recipientUserId, 128)
  const dueAt = parseDate(body.dueAt)
  const referredAt = body.referredAt === undefined ? new Date() : parseDate(body.referredAt)
  if (!referredTo || !reason || !recipientUserId || dueAt === undefined || referredAt === undefined) {
    return NextResponse.json({ error: "يرجى تحديد الجهة والمستخدم المحال إليه وسبب الإحالة وتواريخ صحيحة." }, { status: 422 })
  }

  const recipient = await prisma.user.findFirst({
    where: { id: recipientUserId, active: true, branch: operation.branch },
    select: { id: true },
  })
  if (!recipient) return NextResponse.json({ error: "المستخدم المحال إليه غير نشط أو لا ينتمي إلى فرع العملية." }, { status: 422 })

  const rawRespondents = body.respondents === undefined ? [] : body.respondents
  if (!Array.isArray(rawRespondents) || rawRespondents.length > 30) {
    return NextResponse.json({ error: "قائمة المعنيين بالرد غير صحيحة (الحد الأقصى 30)." }, { status: 422 })
  }
  const respondents = rawRespondents.map((item) => {
    const person = item && typeof item === "object" ? item as Record<string, unknown> : {}
    return {
      name: cleanText(person.name, 200),
      email: cleanText(person.email, 254) || null,
      projectNumber: cleanText(person.projectNumber, 100) || operation.projectNumber,
      projectName: cleanText(person.projectName, 300) || operation.projectName,
      notes: cleanText(person.notes, 2000) || null,
    }
  })
  if (respondents.some((person) => !person.name)) {
    return NextResponse.json({ error: "يجب إدخال اسم صحيح لكل معني بالرد." }, { status: 422 })
  }
  if (respondents.some((person) => person.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email))) {
    return NextResponse.json({ error: "البريد الإلكتروني لأحد المعنيين بالرد غير صحيح." }, { status: 422 })
  }

  try {
    const referral = await prisma.$transaction(async (tx) => {
      const latest = await tx.complaintReferral.aggregate({
        where: { operationId: operation.id },
        _max: { referralNumber: true },
      })
      const referralNumber = (latest._max.referralNumber ?? 0) + 1
      const created = await tx.complaintReferral.create({
        data: {
          operationId: operation.id,
          referralNumber,
          referredAt: referredAt ?? new Date(),
          referredByUserId: user.id,
          referredByName: user.name,
          branch: operation.branch,
          referredTo,
          recipientUserId: recipient.id,
          reason,
          dueAt,
          respondents: {
            create: respondents.map((person) => ({
              ...person,
              branch: operation.branch,
            })),
          },
        },
        include: { respondents: true, recipient: { select: { id: true, name: true, username: true, role: true } } },
      })
      // A formal referral moves a newly received complaint into active processing.
      // Do not downgrade complaints that have already been resolved, closed, or rejected.
      const statusUpdate = await tx.complaintOperation.updateMany({
        where: { id: operation.id, status: { in: ["NEW", "RECEIVED"] } },
        data: { status: "IN_PROGRESS" },
      })
      await tx.auditLog.create({
        data: {
          operationId: operation.id,
          action: "REFERRAL_CREATED",
          performedBy: user.name,
          details: JSON.stringify({
            referralId: created.id,
            referralNumber,
            referredTo,
            respondentCount: respondents.length,
            branch: operation.branch,
            operationStatusChanged: statusUpdate.count > 0,
            operationStatus: statusUpdate.count > 0 ? "IN_PROGRESS" : "UNCHANGED",
          }),
        },
      })
      return created
    }, { isolationLevel: "Serializable" })

    return NextResponse.json({
      success: true,
      referral: {
        id: referral.id,
        referralNumber: referral.referralNumber,
        referredAt: referral.referredAt.toISOString(),
        dueAt: referral.dueAt?.toISOString() ?? null,
        status: referral.status,
        referredTo: referral.referredTo,
        recipient: referral.recipient,
        reason: referral.reason,
        respondents: referral.respondents,
      },
    }, { status: 201 })
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code)
      : ""
    if (code === "P2002" || code === "P2034") {
      return NextResponse.json({ error: "تعذر حجز رقم الإحالة بسبب طلب متزامن؛ أعد المحاولة." }, { status: 409 })
    }
    console.error("Failed to create complaint referral", error)
    return NextResponse.json({ error: "تعذر حفظ الإحالة." }, { status: 500 })
  }
}
