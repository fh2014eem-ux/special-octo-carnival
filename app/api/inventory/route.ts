import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import {
  BRANCHES,
  COMPLAINTS_MANAGER_ROLE,
  DATA_ENTRY_ROLE,
  GENERAL_ADMIN_ROLE,
  SYSTEM_ADMIN_ROLE,
} from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function canonicalBranch(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured?.key || ""
}

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

function canViewAllBranches(user: { role?: string }) {
  return user.role === SYSTEM_ADMIN_ROLE || user.role === GENERAL_ADMIN_ROLE
}

function canUseInventory(user: { role?: string }) {
  return [DATA_ENTRY_ROLE, COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(user.role as typeof DATA_ENTRY_ROLE)
}

function clean(value: unknown, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canUseInventory(user)) return NextResponse.json({ error: "لا تملك صلاحية الاطلاع على المخزون." }, { status: 403 })
  if (!canViewAllBranches(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const params = new URL(request.url).searchParams
  const requestedBranch = clean(params.get("branch"), 100)
  const allBranches = canViewAllBranches(user)
  if (requestedBranch && !allBranches && !branchNames(user.branch || "").includes(requestedBranch)) {
    return NextResponse.json({ error: "لا يمكنك الاطلاع على بيانات فرع آخر." }, { status: 403 })
  }
  const branchFilter = requestedBranch
    ? { branch: { in: branchNames(requestedBranch) } }
    : allBranches ? {} : { branch: { in: branchNames(user.branch || "") } }

  try {
    const [balances, requests, movements] = await Promise.all([
      prisma.inventoryBalance.findMany({ where: branchFilter, orderBy: [{ branch: "asc" }, { itemName: "asc" }, { unit: "asc" }] }),
      prisma.inventoryRequest.findMany({
        where: branchFilter, orderBy: { requestedAt: "desc" }, take: 300,
        select: {
          id: true, requestNumber: true, branch: true, requestedAt: true, itemName: true, unit: true,
          requestedQuantity: true, approvedQuantity: true, purpose: true, status: true,
          expectedReceiptAt: true, receivedAt: true, recipientName: true, projectNumber: true,
          projectName: true, approvedByName: true, approvedAt: true, createdByName: true, notes: true,
        },
      }),
      prisma.inventoryMovement.findMany({
        where: branchFilter, orderBy: { movementDate: "desc" }, take: 300,
        select: {
          id: true, movementNumber: true, branch: true, movementDate: true, movementType: true,
          itemName: true, unit: true, quantity: true, balanceBefore: true, balanceAfter: true,
          fromTo: true, projectNumber: true, projectName: true, notes: true, createdByName: true,
        },
      }),
    ])
    return NextResponse.json({ balances, requests, movements, canDecideRequests: user.role === COMPLAINTS_MANAGER_ROLE || isSystemAdministrator(user), canReceiveRequests: user.role === COMPLAINTS_MANAGER_ROLE || isSystemAdministrator(user), canIssueStock: user.role === COMPLAINTS_MANAGER_ROLE || isSystemAdministrator(user), canManageStock: isSystemAdministrator(user), canCreateRequests: user.role === DATA_ENTRY_ROLE || isSystemAdministrator(user), canChooseBranch: isSystemAdministrator(user) })
  } catch (error) {
    console.error("Inventory read failed", error)
    return NextResponse.json({ error: "تعذر جلب بيانات المخزون." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (user.role !== DATA_ENTRY_ROLE && !isSystemAdministrator(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية إنشاء طلب مخزون." }, { status: 403 })
  }

  const branch = canonicalBranch(clean(user.branch || (isSystemAdministrator(user) ? "الإدارة العامة" : ""), 100))
  if (!branch || !Object.values(BRANCHES).some(item => item.key === branch)) return NextResponse.json({ error: "لا يوجد فرع معتمد مرتبط بالحساب." }, { status: 403 })

  let payload: Record<string, unknown>
  try {
    const body: unknown = await request.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid")
    payload = body as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "صيغة البيانات غير صحيحة." }, { status: 400 })
  }

  const itemName = clean(payload.itemName, 200)
  const unit = clean(payload.unit, 80)
  const purpose = clean(payload.purpose, 2000)
  const projectNumber = clean(payload.projectNumber, 100)
  const rawQuantity = payload.requestedQuantity
  const requestedQuantity = typeof rawQuantity === "number" ? rawQuantity : Number(rawQuantity)
  if (!itemName || !unit || !purpose || !projectNumber || !Number.isSafeInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > 1000000) {
    return NextResponse.json({ error: "أدخل المشروع المعتمد والصنف والوحدة والغرض وكمية صحيحة أكبر من صفر." }, { status: 422 })
  }

  let projectName: string | null = null
  if (projectNumber) {
    const project = await prisma.chmReferenceProject.findUnique({
      where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, active: true },
    })
    if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط في المرجع المركزي." }, { status: 422 })
    if (project.branch && !branchNames(branch).includes(project.branch) && !isSystemAdministrator(user)) {
      return NextResponse.json({ error: "المشروع لا يتبع نطاق فرعك." }, { status: 403 })
    }
    projectName = project.projectName
  }

  try {
    const created = await prisma.$transaction(async tx => {
      const id = randomUUID()
      const requestNumber = `IR-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`
      const item = await tx.inventoryRequest.create({
        data: {
          id, requestNumber, branch, itemName, unit, requestedQuantity, purpose,
          projectNumber: projectNumber || null, projectName,
          createdById: user.id, createdByName: user.name,
          notes: clean(payload.notes, 2000) || null,
        },
      })
      await tx.auditLog.create({
        data: {
          operationId: id, action: "INVENTORY_REQUEST_CREATED", performedBy: user.id,
          details: JSON.stringify({ requestNumber, branch, itemName, unit, requestedQuantity, projectNumber: projectNumber || null }),
        },
      })
      return item
    })
    return NextResponse.json({ message: "تم تسجيل طلب المخزون وإحالته للمراجعة.", item: created }, { status: 201 })
  } catch (error) {
    console.error("Inventory request creation failed", error)
    return NextResponse.json({ error: "تعذر حفظ طلب المخزون." }, { status: 500 })
  }
}
