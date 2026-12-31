import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE, DATA_ENTRY_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const item = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(value => value.name === branch)
  return item ? [item.key, item.name] : [branch]
}

function canReview(role?: string) {
  return [COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(role as never)
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canReview(user.role) && user.role !== DATA_ENTRY_ROLE) return NextResponse.json({ error: "لا تملك صلاحية مراجعة المدخلات الخارجية." }, { status: 403 })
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
      // Keep edits conditional on a reviewable state so an edit racing with
      // approval or transfer cannot overwrite a later workflow decision.
      const claim = await tx.externalSubmission.updateMany({
        where: { id, status: { in: ["RECEIVED", "RETURNED_FOR_COMPLETION"] } },
        data: { payload: body.payload as never },
      })
      if (claim.count !== 1) return null
      const row = await tx.externalSubmission.findUnique({
        where: { id },
        select: { id: true, submissionNumber: true, status: true, updatedAt: true },
      })
      if (!row) return null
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
    if (!updated) return NextResponse.json({ error: "تغيرت حالة المدخل أثناء التعديل؛ حدّث الصفحة ثم أعد المحاولة." }, { status: 409 })
    return NextResponse.json({ item: updated })
  }

  const status = action === "APPROVE" ? "APPROVED_FOR_TRANSFER" : action === "RETURN" ? "RETURNED_FOR_COMPLETION" : "REJECTED"
  const updated = await prisma.$transaction(async tx => {
    // Only one decision may transition a submission from a reviewable state.
    // The conditional write prevents concurrent approve/return/reject requests
    // from overwriting each other's decision or creating misleading audit rows.
    const claim = await tx.externalSubmission.updateMany({
      where: { id, status: { in: ["RECEIVED", "RETURNED_FOR_COMPLETION"] } },
      data: {
        status, reviewedAt: new Date(), reviewedById: user.id, reviewedByName: user.name || user.id,
        reviewNote: action === "RETURN" ? note : action === "APPROVE" ? note || null : null,
        rejectionReason: action === "REJECT" ? rejectionReason : null,
      },
    })
    if (claim.count !== 1) return null
    const row = await tx.externalSubmission.findUnique({
      where: { id },
      select: { id: true, submissionNumber: true, module: true, branch: true, status: true, reviewedAt: true, reviewNote: true, rejectionReason: true },
    })
    if (!row) return null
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
  if (!updated) return NextResponse.json({ error: "تغيرت حالة المدخل أثناء المراجعة؛ حدّث الصفحة للتحقق من القرار الحالي." }, { status: 409 })
  return NextResponse.json({ item: updated })
}
