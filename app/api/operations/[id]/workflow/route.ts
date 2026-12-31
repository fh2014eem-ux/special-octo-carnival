import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { COMPLAINTS_MANAGER_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type WorkflowAction = "approve" | "return_to_entry" | "return_to_branch"

function readDetails(value: string | null): Record<string, unknown> {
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

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "بيانات الإجراء غير صحيحة." }, { status: 400 })
  }

  const action = body.action as WorkflowAction
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) : ""
  if (!["approve", "return_to_entry", "return_to_branch"].includes(action)) {
    return NextResponse.json({ error: "إجراء المراجعة غير معروف." }, { status: 422 })
  }
  if (action !== "approve" && note.length < 3) {
    return NextResponse.json({ error: "يرجى توضيح سبب الإعادة قبل تنفيذ الإجراء." }, { status: 422 })
  }

  const systemAdmin = isSystemAdministrator(user)
  const branchManager = user.role === COMPLAINTS_MANAGER_ROLE
  if (action === "return_to_branch" && !systemAdmin) {
    return NextResponse.json({ error: "إعادة العملية إلى الفرع من صلاحية مدير النظام فقط." }, { status: 403 })
  }
  if ((action === "approve" || action === "return_to_entry") && !systemAdmin && !branchManager) {
    return NextResponse.json({ error: "مراجعة العمليات وإعادتها لمدخل البيانات من صلاحية مسؤول الشكاوى." }, { status: 403 })
  }
  if (!systemAdmin && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id } = await params
  try {
    const result = await prisma.$transaction(async (tx) => {
      const operation = await tx.complaintOperation.findFirst({
        where: { OR: [{ id }, { operationNumber: id }], ...(systemAdmin ? {} : { branch: user.branch }) },
        select: { id: true, operationNumber: true, branch: true, additionalData: true },
      })
      if (!operation) return { error: "العملية غير موجودة ضمن نطاق صلاحياتك.", status: 404 as const }

      const details = readDetails(operation.additionalData)
      const current = typeof details.workflowStatus === "string" ? details.workflowStatus : "APPROVED"
      if (action === "approve" && current !== "PENDING_BRANCH_REVIEW") {
        return { error: "لا يمكن اعتماد العملية في حالتها الحالية.", status: 409 as const }
      }
      if (action === "return_to_entry" && current !== "PENDING_BRANCH_REVIEW") {
        return { error: "يمكن إعادة العملية لمدخل البيانات فقط إذا كانت بانتظار مراجعة الفرع.", status: 409 as const }
      }
      if (action === "return_to_branch" && current !== "APPROVED") {
        return { error: "يمكن إعادة العملية للفرع بعد اعتمادها فقط.", status: 409 as const }
      }

      const nextStatus = action === "approve"
        ? "APPROVED"
        : action === "return_to_entry"
          ? "RETURNED_TO_ENTRY"
          : "RETURNED_TO_BRANCH"
      const updatedDetails = {
        ...details,
        workflowStatus: nextStatus,
        reviewNote: note || null,
        reviewedBy: user.id,
        reviewedByName: user.name,
        reviewedAt: new Date().toISOString(),
        reviewAction: action,
      }

      const claim = await tx.complaintOperation.updateMany({
        where: { id: operation.id, additionalData: operation.additionalData },
        data: { additionalData: JSON.stringify(updatedDetails) },
      })
      if (claim.count !== 1) {
        return { error: "تغيرت حالة العملية أثناء المراجعة؛ حدّث الصفحة ثم أعد المحاولة.", status: 409 as const }
      }
      await tx.auditLog.create({
        data: {
          operationId: operation.id,
          action: action === "approve" ? "BRANCH_APPROVE" : action === "return_to_entry" ? "RETURN_TO_DATA_ENTRY" : "RETURN_TO_BRANCH",
          performedBy: user.name || user.username || user.id,
          details: note || "اعتماد العملية بعد مراجعة الفرع.",
        },
      })
      return { operationNumber: operation.operationNumber, workflowStatus: nextStatus, reviewNote: note || null }
    })

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json({ result })
  } catch (error) {
    console.error("Operation workflow action failed", error)
    return NextResponse.json({ error: "تعذر حفظ إجراء المراجعة. لم يتم تأكيد التغيير." }, { status: 500 })
  }
}
