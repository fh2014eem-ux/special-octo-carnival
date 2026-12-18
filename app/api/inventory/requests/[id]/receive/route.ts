import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"

function canonicalBranch(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured?.key || branch
}

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (user.role !== COMPLAINTS_MANAGER_ROLE && !isSystemAdministrator(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية إثبات استلام الطلب." }, { status: 403 })
  }
  let payload: { recipientName?: unknown; notes?: unknown }
  try { payload = await request.json() } catch {
    return NextResponse.json({ error: "صيغة البيانات غير صحيحة." }, { status: 400 })
  }
  const recipientName = typeof payload.recipientName === "string" ? payload.recipientName.trim().slice(0, 160) : ""
  const notes = typeof payload.notes === "string" ? payload.notes.trim().slice(0, 2000) : ""
  if (!recipientName) return NextResponse.json({ error: "اسم مستلم المواد مطلوب." }, { status: 422 })

  const { id } = await context.params
  const branch = user.branch || ""
  try {
    const result = await prisma.$transaction(async tx => {
      const requestWhere = { id, ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames(branch) } }) }
      const inventoryRequest = await tx.inventoryRequest.findFirst({ where: requestWhere })
      if (!inventoryRequest) throw new Error("NOT_FOUND")
      if (inventoryRequest.status !== "APPROVED" || !inventoryRequest.approvedQuantity || inventoryRequest.approvedQuantity < 1) throw new Error("NOT_APPROVED")

      const changed = await tx.inventoryRequest.updateMany({
        where: { id, status: "APPROVED", ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames(branch) } }) },
        data: { status: "RECEIVED", receivedAt: new Date(), recipientName, notes: notes || inventoryRequest.notes },
      })
      if (changed.count !== 1) throw new Error("CONCURRENT_CHANGE")

      const quantity = inventoryRequest.approvedQuantity
      const balance = await tx.inventoryBalance.upsert({
        where: { branch_itemName_unit: { branch: canonicalBranch(inventoryRequest.branch), itemName: inventoryRequest.itemName, unit: inventoryRequest.unit } },
        create: { branch: canonicalBranch(inventoryRequest.branch), itemName: inventoryRequest.itemName, unit: inventoryRequest.unit, quantityOnHand: quantity },
        update: { quantityOnHand: { increment: quantity } },
      })
      const movement = await tx.inventoryMovement.create({
        data: {
          id: randomUUID(),
          movementNumber: `IM-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          branch: canonicalBranch(inventoryRequest.branch), movementDate: new Date(), movementType: "توريد",
          itemName: inventoryRequest.itemName, unit: inventoryRequest.unit, quantity,
          balanceBefore: balance.quantityOnHand - quantity, balanceAfter: balance.quantityOnHand,
          fromTo: "استلام طلب مخزون", projectNumber: inventoryRequest.projectNumber,
          projectName: inventoryRequest.projectName, requestId: inventoryRequest.id,
          notes: notes || null, createdById: user.id, createdByName: user.name,
        },
      })
      await tx.auditLog.create({
        data: {
          operationId: inventoryRequest.id, action: "INVENTORY_REQUEST_RECEIVED",
          performedBy: user.id,
          details: JSON.stringify({ requestNumber: inventoryRequest.requestNumber, movementNumber: movement.movementNumber, quantity, recipientName }),
        },
      })
      return { request: { id: inventoryRequest.id, status: "RECEIVED", receivedAt: new Date(), recipientName }, movement, balance }
    }, { isolationLevel: "Serializable" })
    return NextResponse.json({ message: "تم إثبات الاستلام وتحديث رصيد المخزون.", ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message === "NOT_FOUND") return NextResponse.json({ error: "الطلب غير موجود ضمن نطاق صلاحيتك." }, { status: 404 })
    if (message === "NOT_APPROVED") return NextResponse.json({ error: "لا يمكن الاستلام إلا لطلب معتمد لم يُستلم سابقاً." }, { status: 409 })
    if (message === "CONCURRENT_CHANGE") return NextResponse.json({ error: "تغيرت حالة الطلب أثناء المعالجة؛ حدّث القائمة." }, { status: 409 })
    console.error("Inventory receipt failed", error)
    return NextResponse.json({ error: "تعذر إثبات استلام المواد." }, { status: 500 })
  }
}
