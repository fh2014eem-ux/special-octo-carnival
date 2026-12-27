import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const dynamic = "force-dynamic"

function names(branch: string) {
  const item = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(value => value.name === branch)
  return item ? [item.key, item.name] : [branch]
}

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  const allBranches = isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE
  if (!allBranches && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  const branchFilter = allBranches ? {} : { branch: { in: names(user.branch || "") } }

  try {
    const [external, operations, inventory] = await Promise.all([
      prisma.externalSubmission.groupBy({ by: ["module", "status"], where: { ...branchFilter, status: { in: ["RECEIVED", "RETURNED_FOR_COMPLETION", "APPROVED_FOR_TRANSFER"] } }, _count: { _all: true } }),
      prisma.complaintOperation.findMany({
        where: {
          ...branchFilter,
          status: { not: "CLOSED" },
          ...(user.role === DATA_ENTRY_ROLE ? { createdById: user.id } : {}),
        },
        select: { additionalData: true, createdById: true },
      }),
      [COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(user.role as never)
        ? prisma.inventoryRequest.count({ where: { ...branchFilter, status: "PENDING" } })
        : Promise.resolve(0),
    ])
    const operationReviewCount = operations.filter(row => {
      try {
        const extra = row.additionalData ? JSON.parse(row.additionalData) : {}
        if (user.role === DATA_ENTRY_ROLE) return row.createdById === user.id && extra.workflowStatus === "RETURNED_TO_ENTRY"
        return extra.workflowStatus === "PENDING_BRANCH_REVIEW" || extra.workflowStatus === "RETURNED_TO_BRANCH"
      } catch { return false }
    }).length
    const externalTotal = external.reduce((sum, item) => sum + item._count._all, 0)
    const externalByModule = external.reduce<Record<string, number>>((totals, item) => { totals[item.module] = (totals[item.module] || 0) + item._count._all; return totals }, {})
    return NextResponse.json({
      total: externalTotal + operationReviewCount + inventory,
      external: externalByModule,
      operations: operationReviewCount,
      inventory,
    })
  } catch (error) {
    console.error("Notification counts failed", error)
    return NextResponse.json({ error: "تعذر تحميل أعداد الإشعارات." }, { status: 500 })
  }
}
