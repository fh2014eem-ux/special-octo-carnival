import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (user.role !== COMPLAINTS_MANAGER_ROLE && !isSystemAdministrator(user)) {
    return NextResponse.json({ error: "هذه العملية مخصصة لمسؤول الشكاوى والامتثال أو مدير النظام." }, { status: 403 })
  }
  const branch = user.branch || (isSystemAdministrator(user) ? "الإدارة العامة" : "")
  if (!branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  let payload: { decision?: unknown; approvedQuantity?: unknown; notes?: unknown }
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: "صيغة البيانات غير صحيحة." }, { status: 400 })
  }
  const decision = payload.decision
  if (decision !== "APPROVE" && decision !== "REJECT") {
    return NextResponse.json({ error: "حدد قرار الاعتماد أو الرفض." }, { status: 422 })
  }
  const approvedQuantity = payload.approvedQuantity === undefined ? undefined : Number(payload.approvedQuantity)
  if (decision === "APPROVE" && approvedQuantity !== undefined && (!Number.isSafeInteger(approvedQuantity) || approvedQuantity < 1)) {
    return NextResponse.json({ error: "الكمية المعتمدة يجب أن تكون عدداً صحيحاً موجباً." }, { status: 422 })
  }
  const notes = typeof payload.notes === "string" ? payload.notes.trim().slice(0, 2000) : ""
  const { id } = await context.params

  try {
    const item = await prisma.$transaction(async tx => {
      const where = { id, ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames(branch) } }) }
      const current = await tx.inventoryRequest.findFirst({ where })
      if (!current) throw new Error("NOT_FOUND")
      if (current.status !== "PENDING") throw new Error("NOT_PENDING")
      const quantity = approvedQuantity ?? current.requestedQuantity
      if (decision === "APPROVE" && quantity > current.requestedQuantity) throw new Error("QUANTITY_EXCEEDS_REQUEST")

      const changed = await tx.inventoryRequest.updateMany({
        where: { id, status: "PENDING", ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames(branch) } }) },
        data: decision === "APPROVE"
          ? { status: "APPROVED", approvedQuantity: quantity, approvedById: user.id, approvedByName: user.name, approvedAt: new Date(), notes: notes || current.notes }
          : { status: "REJECTED", approvedQuantity: 0, approvedById: user.id, approvedByName: user.name, approvedAt: new Date(), notes: notes || current.notes },
      })
      if (changed.count !== 1) throw new Error("CONCURRENT_CHANGE")
      const updated = await tx.inventoryRequest.findUniqueOrThrow({ where: { id } })
      await tx.auditLog.create({
        data: {
          operationId: id, action: decision === "APPROVE" ? "INVENTORY_REQUEST_APPROVED" : "INVENTORY_REQUEST_REJECTED",
          performedBy: user.id,
          details: JSON.stringify({ requestNumber: current.requestNumber, approvedQuantity: decision === "APPROVE" ? quantity : 0, notes }),
        },
      })
      return updated
    }, { isolationLevel: "Serializable" })
    return NextResponse.json({ message: decision === "APPROVE" ? "تم اعتماد الطلب." : "تم رفض الطلب.", item })
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message === "NOT_FOUND") return NextResponse.json({ error: "الطلب غير موجود ضمن نطاق صلاحيتك." }, { status: 404 })
    if (message === "NOT_PENDING" || message === "CONCURRENT_CHANGE") return NextResponse.json({ error: "تمت معالجة الطلب مسبقاً أو تغيرت حالته؛ حدّث القائمة." }, { status: 409 })
    if (message === "QUANTITY_EXCEEDS_REQUEST") return NextResponse.json({ error: "لا يمكن اعتماد كمية أكبر من الكمية المطلوبة." }, { status: 422 })
    console.error("Inventory request decision failed", error)
    return NextResponse.json({ error: "تعذر معالجة قرار الطلب." }, { status: 500 })
  }
}
