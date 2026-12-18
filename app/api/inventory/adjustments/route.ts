import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES } from "@/lib/data/constants"

function canonicalBranch(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured?.key || branch
}

export const runtime = "nodejs"

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user)) return NextResponse.json({ error: "التسوية مخصصة لمدير النظام." }, { status: 403 })
  let body: { branch?: unknown; itemName?: unknown; unit?: unknown; quantity?: unknown; direction?: unknown; reason?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: "صيغة البيانات غير صحيحة." }, { status: 400 }) }
  const branch = canonicalBranch(typeof body.branch === "string" ? body.branch.trim().slice(0, 100) : "")
  const itemName = typeof body.itemName === "string" ? body.itemName.trim().slice(0, 200) : ""
  const unit = typeof body.unit === "string" ? body.unit.trim().slice(0, 80) : ""
  const direction = body.direction
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 2000) : ""
  const quantity = typeof body.quantity === "number" ? body.quantity : Number(body.quantity)
  if (!Object.values(BRANCHES).some(item => item.key === branch) || !itemName || !unit || !reason || !["INCREASE", "DECREASE"].includes(String(direction)) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000) {
    return NextResponse.json({ error: "أدخل بيانات التسوية والاتجاه والكمية الصحيحة وسبب التسوية." }, { status: 422 })
  }
  try {
    const result = await prisma.$transaction(async tx => {
      const where = { branch, itemName, unit }
      const current = await tx.inventoryBalance.findUnique({ where: { branch_itemName_unit: where } })
      if (direction === "DECREASE" && !current) throw new Error("NO_BALANCE")
      if (direction === "DECREASE" && current!.quantityOnHand < quantity) throw new Error("INSUFFICIENT")
      const balance = direction === "INCREASE"
        ? await tx.inventoryBalance.upsert({
            where: { branch_itemName_unit: where },
            create: { ...where, quantityOnHand: quantity },
            update: { quantityOnHand: { increment: quantity } },
          })
        : await (async () => {
            const changed = await tx.inventoryBalance.updateMany({ where: { id: current!.id, quantityOnHand: { gte: quantity } }, data: { quantityOnHand: { decrement: quantity } } })
            if (changed.count !== 1) throw new Error("CONCURRENT_CHANGE")
            return tx.inventoryBalance.findUniqueOrThrow({ where: { id: current!.id } })
          })()
      const movement = await tx.inventoryMovement.create({
        data: {
          id: randomUUID(), movementNumber: `IM-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          branch, movementDate: new Date(), movementType: direction === "INCREASE" ? "تسوية بالزيادة" : "تسوية بالنقص",
          itemName, unit, quantity,
          balanceBefore: direction === "INCREASE" ? balance.quantityOnHand - quantity : balance.quantityOnHand + quantity,
          balanceAfter: balance.quantityOnHand, fromTo: "تسوية مخزنية", notes: reason,
          createdById: user.id, createdByName: user.name,
        },
      })
      await tx.auditLog.create({ data: { operationId: movement.id, action: "INVENTORY_STOCK_ADJUSTED", performedBy: user.id,
        details: JSON.stringify({ movementNumber: movement.movementNumber, branch, itemName, unit, quantity, direction, reason }) } })
      return { balance, movement }
    }, { isolationLevel: "Serializable" })
    return NextResponse.json({ message: "تمت التسوية وتحديث الرصيد.", ...result }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message === "NO_BALANCE") return NextResponse.json({ error: "لا يوجد رصيد لهذا الصنف لإجراء تسوية بالنقص." }, { status: 409 })
    if (message === "INSUFFICIENT") return NextResponse.json({ error: "لا يمكن أن ينتج عن التسوية رصيد سالب." }, { status: 409 })
    if (message === "CONCURRENT_CHANGE") return NextResponse.json({ error: "تغير الرصيد أثناء التسوية؛ أعد المحاولة." }, { status: 409 })
    console.error("Inventory adjustment failed", error)
    return NextResponse.json({ error: "تعذر تنفيذ التسوية." }, { status: 500 })
  }
}
