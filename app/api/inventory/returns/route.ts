import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES } from "@/lib/data/constants"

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
  if (!isSystemAdministrator(user)) return NextResponse.json({ error: "تسجيل الإرجاع مخصص لمدير النظام." }, { status: 403 })
  let body: { branch?: unknown; itemName?: unknown; unit?: unknown; quantity?: unknown; fromTo?: unknown; notes?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: "صيغة البيانات غير صحيحة." }, { status: 400 }) }
  const branch = canonicalBranch(typeof body.branch === "string" ? body.branch.trim().slice(0, 100) : "")
  const itemName = typeof body.itemName === "string" ? body.itemName.trim().slice(0, 200) : ""
  const unit = typeof body.unit === "string" ? body.unit.trim().slice(0, 80) : ""
  const fromTo = typeof body.fromTo === "string" ? body.fromTo.trim().slice(0, 200) : ""
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 2000) : ""
  const quantity = typeof body.quantity === "number" ? body.quantity : Number(body.quantity)
  if (!Object.values(BRANCHES).some(item => item.key === branch) || !itemName || !unit || !fromTo || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000) {
    return NextResponse.json({ error: "أدخل الفرع والصنف والوحدة والجهة المعيدة وكمية صحيحة موجبة." }, { status: 422 })
  }
  try {
    const result = await prisma.$transaction(async tx => {
      const balance = await tx.inventoryBalance.upsert({
        where: { branch_itemName_unit: { branch, itemName, unit } },
        create: { branch, itemName, unit, quantityOnHand: quantity },
        update: { quantityOnHand: { increment: quantity } },
      })
      const movement = await tx.inventoryMovement.create({
        data: {
          id: randomUUID(), movementNumber: `IM-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          branch, movementDate: new Date(), movementType: "إرجاع", itemName, unit, quantity,
          balanceBefore: balance.quantityOnHand - quantity, balanceAfter: balance.quantityOnHand,
          fromTo, notes: notes || null, createdById: user.id, createdByName: user.name,
        },
      })
      await tx.auditLog.create({ data: { operationId: movement.id, action: "INVENTORY_STOCK_RETURNED", performedBy: user.id,
        details: JSON.stringify({ movementNumber: movement.movementNumber, branch, itemName, unit, quantity, fromTo }) } })
      return { balance, movement }
    }, { isolationLevel: "Serializable" })
    return NextResponse.json({ message: "تم تسجيل الإرجاع وتحديث الرصيد.", ...result }, { status: 201 })
  } catch (error) {
    console.error("Inventory return failed", error)
    return NextResponse.json({ error: "تعذر تسجيل إرجاع المواد." }, { status: 500 })
  }
}
