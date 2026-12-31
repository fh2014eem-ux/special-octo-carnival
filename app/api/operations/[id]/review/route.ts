import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  canManageBranchComplaints,
  getAuthenticatedUser,
  isSystemAdministrator,
} from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function parseDetails(value: string | null): Record<string, unknown> {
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

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canManageBranchComplaints(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية مراجعة العمليات." }, { status: 403 })
  }
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "صيغة الطلب غير صحيحة." }, { status: 400 })
  }

  const action = typeof body.action === "string" ? body.action : ""
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 2000) : ""
  if (!["APPROVE", "RETURN_TO_ENTRY", "RETURN_TO_BRANCH"].includes(action)) {
    return NextResponse.json({ error: "إجراء المراجعة غير معتمد." }, { status: 422 })
  }
  if (action !== "APPROVE" && !reason) {
    return NextResponse.json({ error: "يرجى كتابة سبب إعادة العملية قبل الحفظ." }, { status: 422 })
  }
  if (action === "RETURN_TO_BRANCH" && !isSystemAdministrator(user)) {
    return NextResponse.json({ error: "إعادة العملية إلى الفرع متاحة للإدارة العامة ومدير النظام فقط." }, { status: 403 })
  }

  const { id } = await params
  const existing = await prisma.complaintOperation.findFirst({
    where: {
      OR: [{ id }, { operationNumber: id }],
      ...(isSystemAdministrator(user) ? {} : { branch: user.branch }),
    },
    select: {
      id: true,
      operationNumber: true,
      branch: true,
      additionalData: true,
    },
  })
  if (!existing) {
    return NextResponse.json({ error: "العملية غير موجودة أو خارج نطاق صلاحياتك." }, { status: 404 })
  }

  const details = parseDetails(existing.additionalData)
  const currentStatus = typeof details.workflowStatus === "string" ? details.workflowStatus : "APPROVED"
  const branchReviewableStatuses = ["PENDING_BRANCH_REVIEW", "RETURNED_TO_BRANCH"]
  if (action !== "RETURN_TO_BRANCH" && !branchReviewableStatuses.includes(currentStatus)) {
    return NextResponse.json({ error: "هذه العملية ليست بانتظار مراجعة الفرع." }, { status: 409 })
  }
  if (action === "RETURN_TO_BRANCH" && currentStatus === "RETURNED_TO_BRANCH") {
    return NextResponse.json({ error: "سبق إعادة هذه العملية إلى الفرع." }, { status: 409 })
  }

  const now = new Date().toISOString()
  const reviewHistory = Array.isArray(details.reviewHistory) ? details.reviewHistory : []
  const nextDetails = {
    ...details,
    reviewHistory: [...reviewHistory, {
      action,
      reason: reason || "",
      performedBy: user.id,
      performedByName: user.name,
      performedAt: now,
      previousStatus: currentStatus,
    }].slice(-50),
    workflowStatus:
      action === "APPROVE"
        ? "APPROVED"
        : action === "RETURN_TO_ENTRY"
          ? "RETURNED_TO_ENTRY"
          : "RETURNED_TO_BRANCH",
    reviewNote: reason || "",
    reviewedBy: user.id,
    reviewedByName: user.name,
    reviewedAt: now,
  }
  const nextBranch =
    action === "RETURN_TO_BRANCH" && typeof details.originBranch === "string" && details.originBranch
      ? details.originBranch
      : existing.branch

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.complaintOperation.updateMany({
        where: { id: existing.id, additionalData: existing.additionalData },
        data: {
          additionalData: JSON.stringify(nextDetails),
          ...(nextBranch !== existing.branch ? { branch: nextBranch } : {}),
        },
      })
      if (claim.count !== 1) throw new Error("CONCURRENT_CHANGE")
      const row = await tx.complaintOperation.findUniqueOrThrow({
        where: { id: existing.id },
        select: { id: true, operationNumber: true, branch: true, updatedAt: true },
      })
      await tx.auditLog.create({
        data: {
          operationId: row.id,
          action: action === "APPROVE" ? "BRANCH_REVIEW_APPROVED" : action,
          performedBy: `${user.name} (${user.id})`,
          details: JSON.stringify({
            operationNumber: existing.operationNumber,
            previousWorkflowStatus: currentStatus,
            nextWorkflowStatus: nextDetails.workflowStatus,
            reason,
            previousBranch: existing.branch,
            nextBranch: row.branch,
          }),
        },
      })
      return row
    })
    return NextResponse.json({
      success: true,
      operation: {
        id: updated.id,
        operationNo: updated.operationNumber,
        workflowStatus: nextDetails.workflowStatus,
        branch: updated.branch,
        reviewNote: reason,
        updatedAt: updated.updatedAt.toISOString(),
      },
    })
  } catch (error) {
    if (error instanceof Error && error.message === "CONCURRENT_CHANGE") {
      return NextResponse.json({ error: "تغيرت بيانات العملية أثناء المراجعة؛ حدّث الصفحة ثم أعد المحاولة." }, { status: 409 })
    }
    console.error("Operation review failed", error)
    return NextResponse.json({ error: "تعذر حفظ قرار المراجعة. لم يتم تأكيد التعديل." }, { status: 500 })
  }
}
