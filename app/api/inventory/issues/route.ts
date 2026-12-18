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

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (user.role !== COMPLAINTS_MANAGER_ROLE && !isSystemAdministrator(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية صرف المواد." }, { status: 403 })
  }
  let payload: { itemName?: unknown; unit?: unknown; quantity?: unknown; branch?: unknown; recipient?: unknown; projectNumber?: unknown; notes?: unknown }
  try { payload = await request.json() } catch {
    return NextResponse.json({ error: "صيغة البيانات غير صحيحة." }, { status: 400 })
  }
  const itemName = typeof payload.itemName === "string" ? payload.itemName.trim().slice(0, 200) : ""
  const unit = typeof payload.unit === "string" ? payload.unit.trim().slice(0, 80) : ""
  const recipient = typeof payload.recipient === "string" ? payload.recipient.trim().slice(0, 160) : ""
  const notes = typeof payload.notes === "string" ? payload.notes.trim().slice(0, 2000) : ""
  const projectNumber = typeof payload.projectNumber === "string" ? payload.projectNumber.trim().slice(0, 100) : ""
  const quantity = typeof payload.quantity === "number" ? payload.quantity : Number(payload.quantity)
  const branch = canonicalBranch(isSystemAdministrator(user) && typeof payload.branch === "string" ? payload.branch.trim().slice(0, 100) : (user.branch || ""))
  if (!Object.values(BRANCHES).some(item => item.key === branch) || !itemName || !unit || !recipient || !projectNumber || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000) {
    return NextResponse.json({ error: "أدخل الفرع والمشروع المعتمد والصنف والوحدة والمستلم وكمية صحيحة موجبة." }, { status: 422 })
  }
  if (!isSystemAdministrator(user) && !branchNames(user.branch || "").includes(branch)) {
    return NextResponse.json({ error: "لا يمكنك الصرف من فرع آخر." }, { status: 403 })
  }
  let projectName: string | null = null
  if (projectNumber) {
    const project = await prisma.chmReferenceProject.findUnique({ where: { projectNumber }, select: { projectName: true, active: true, branch: true } })
    if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط." }, { status: 422 })
    if (project.branch && !branchNames(branch).includes(project.branch) && !isSystemAdministrator(user)) return NextResponse.json({ error: "المشروع خارج نطاق الفرع." }, { status: 403 })
    projectName = project.projectName
  }
  try {
    const result = await prisma.$transaction(async tx => {
      const where = { branch: { in: branchNames(branch) }, itemName, unit }
      const current = await tx.inventoryBalance.findFirst({ where })
      if (!current) throw new Error("NO_BALANCE")
      if (current.quantityOnHand < quantity) throw new Error("INSUFFICIENT")
      const changed = await tx.inventoryBalance.updateMany({
        where: { id: current.id, quantityOnHand: { gte: quantity } },
        data: { quantityOnHand: { decrement: quantity } },
      })
      if (changed.count !== 1) throw new Error("CONCURRENT_CHANGE")
      const updated = await tx.inventoryBalance.findUniqueOrThrow({ where: { id: current.id } })
      const movement = await tx.inventoryMovement.create({
        data: {
          id: randomUUID(), movementNumber: `IM-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          branch: current.branch, movementDate: new Date(), movementType: "صرف",
          itemName, unit, quantity, balanceBefore: current.quantityOnHand, balanceAfter: updated.quantityOnHand,
          fromTo: recipient, projectNumber: projectNumber || null, projectName,
          notes: notes || null, createdById: user.id, createdByName: user.name,
        },
      })
      await tx.auditLog.create({
        data: { operationId: movement.id, action: "INVENTORY_STOCK_ISSUED", performedBy: user.id,
          details: JSON.stringify({ movementNumber: movement.movementNumber, branch: current.branch, itemName, unit, quantity, recipient, projectNumber: projectNumber || null }) },
      })
      return { movement, balance: updated }
    }, { isolationLevel: "Serializable" })
    return NextResponse.json({ message: "تم صرف المواد وتحديث الرصيد.", ...result }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message === "NO_BALANCE") return NextResponse.json({ error: "لا يوجد رصيد لهذا الصنف في الفرع المحدد." }, { status: 409 })
    if (message === "INSUFFICIENT") return NextResponse.json({ error: "الرصيد المتاح لا يكفي لإتمام الصرف." }, { status: 409 })
    if (message === "CONCURRENT_CHANGE") return NextResponse.json({ error: "تغير الرصيد أثناء العملية؛ أعد تحميل البيانات وحاول مجدداً." }, { status: 409 })
    console.error("Inventory issue failed", error)
    return NextResponse.json({ error: "تعذر صرف المواد." }, { status: 500 })
  }
}
