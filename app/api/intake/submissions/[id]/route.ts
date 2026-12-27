import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const item = Object.values({
    Taiz: { key: "Taiz", name: "فرع تعز" }, Aden: { key: "Aden", name: "فرع عدن" },
    Mukalla: { key: "Mukalla", name: "فرع المكلا" }, Marib: { key: "Marib", name: "مكتب مأرب" },
    Sanaa: { key: "Sanaa", name: "فرع صنعاء" }, Amran: { key: "Amran", name: "فرع عمران" },
    Hajjah: { key: "Hajjah", name: "فرع حجة" }, Hodeidah: { key: "Hodeidah", name: "فرع الحديدة" },
    Ibb: { key: "Ibb", name: "فرع إب" }, General: { key: "General", name: "الإدارة العامة" },
  }).find(value => value.key === branch || value.name === branch)
  return item ? [item.key, item.name] : [branch]
}

function canReview(role?: string) {
  return [COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(role as never)
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canReview(user.role) && user.role !== "مدخل بيانات") return NextResponse.json({ error: "لا تملك صلاحية مراجعة المدخلات الخارجية." }, { status: 403 })
  if (!isSystemAdministrator(user) && user.role !== GENERAL_ADMIN_ROLE && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "صيغة قرار المراجعة غير صحيحة." }, { status: 400 })
  }
  const action = typeof body.action === "string" ? body.action : ""
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 3000) : ""
  const rejectionReason = typeof body.rejectionReason === "string" ? body.rejectionReason.trim().slice(0, 3000) : ""
  if (!["UPDATE", "APPROVE", "RETURN", "REJECT"].includes(action)) return NextResponse.json({ error: "قرار المراجعة غير معروف." }, { status: 422 })
  if (action !== "UPDATE" && !canReview(user.role)) return NextResponse.json({ error: "قرار الاعتماد أو الرفض أو الإعادة متاح لمسؤول المراجعة فقط." }, { status: 403 })
  if (action === "UPDATE" && (!body.payload || typeof body.payload !== "object" || Array.isArray(body.payload))) return NextResponse.json({ error: "بيانات التعديل يجب أن تكون كائناً صحيحاً." }, { status: 422 })
  if (action === "RETURN" && !note) return NextResponse.json({ error: "اكتب متطلبات الاستكمال قبل إعادة المدخل." }, { status: 422 })
  if (action === "REJECT" && !rejectionReason) return NextResponse.json({ error: "سبب الرفض إلزامي." }, { status: 422 })

  const { id } = await params
  const existing = await prisma.externalSubmission.findFirst({
    where: { id, ...(isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE ? {} : { branch: { in: branchNames(user.branch || "") } }) },
    select: { id: true, submissionNumber: true, status: true, branch: true, module: true },
  })
  if (!existing) return NextResponse.json({ error: "المدخل غير موجود أو خارج نطاق صلاحياتك." }, { status: 404 })
  if (!["RECEIVED", "RETURNED_FOR_COMPLETION"].includes(existing.status)) {
    return NextResponse.json({ error: "لا يمكن تغيير القرار بعد اعتماده أو رفضه نهائياً." }, { status: 409 })
  }

  if (action === "UPDATE") {
    if (JSON.stringify(body.payload).length > 500000) return NextResponse.json({ error: "حجم بيانات التعديل أكبر من الحد المسموح." }, { status: 413 })
    const updated = await prisma.$transaction(async tx => {
      const row = await tx.externalSubmission.update({
        where: { id },
        data: { payload: body.payload as never },
        select: { id: true, submissionNumber: true, status: true, updatedAt: true },
      })
      await tx.auditLog.create({
        data: {
          operationId: id,
          action: "EXTERNAL_SUBMISSION_EDITED",
          performedBy: user.name || user.id,
          details: JSON.stringify({ submissionNumber: existing.submissionNumber, module: existing.module, branch: existing.branch }),
        },
      })
      return row
    })
    return NextResponse.json({ item: updated })
  }

  const status = action === "APPROVE" ? "APPROVED_FOR_TRANSFER" : action === "RETURN" ? "RETURNED_FOR_COMPLETION" : "REJECTED"
  const updated = await prisma.$transaction(async tx => {
    const row = await tx.externalSubmission.update({
      where: { id },
      data: {
        status, reviewedAt: new Date(), reviewedById: user.id, reviewedByName: user.name || user.id,
        reviewNote: action === "RETURN" ? note : action === "APPROVE" ? note || null : null,
        rejectionReason: action === "REJECT" ? rejectionReason : null,
      },
      select: { id: true, submissionNumber: true, module: true, branch: true, status: true, reviewedAt: true, reviewNote: true, rejectionReason: true },
    })
    await tx.auditLog.create({
      data: {
        operationId: id,
        action: action === "APPROVE" ? "EXTERNAL_SUBMISSION_APPROVED_FOR_TRANSFER" : action === "RETURN" ? "EXTERNAL_SUBMISSION_RETURNED" : "EXTERNAL_SUBMISSION_REJECTED",
        performedBy: user.name || user.id,
        details: JSON.stringify({ submissionNumber: existing.submissionNumber, module: existing.module, branch: existing.branch, note: note || null, rejectionReason: rejectionReason || null }),
      },
    })
    return row
  })
  return NextResponse.json({ item: updated })
}
