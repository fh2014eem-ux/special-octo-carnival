import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, GENERAL_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })

  const allBranches = isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE
  if (!allBranches && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }
  const scope = allBranches ? {} : { branch: { in: branchNames(user.branch || "") } }

  try {
    const [
      operations,
      operationsByStatus,
      awareness,
      awarenessByType,
      boxes,
      openingMinutes,
      monitoringVisits,
      inventoryItems,
      inventoryRequests,
      externalSubmissions,
      externalByStatus,
    ] = await Promise.all([
      prisma.complaintOperation.count({ where: scope }),
      prisma.complaintOperation.groupBy({ by: ["status"], where: scope, _count: { _all: true }, orderBy: { status: "asc" } }),
      prisma.fieldAwareness.count({ where: scope }),
      prisma.fieldAwareness.groupBy({ by: ["awarenessType"], where: scope, _count: { _all: true }, orderBy: { awarenessType: "asc" } }),
      prisma.fieldBox.count({ where: scope }),
      prisma.boxOpeningMinute.count({ where: scope }),
      prisma.fieldMonitoringVisit.count({ where: scope }),
      prisma.inventoryItem.count({ where: scope }),
      prisma.inventoryRequest.count({ where: scope }),
      prisma.externalSubmission.count({ where: scope }),
      prisma.externalSubmission.groupBy({ by: ["status"], where: scope, _count: { _all: true }, orderBy: { status: "asc" } }),
    ])

    return NextResponse.json({
      summary: {
        operations,
        operationsByStatus: operationsByStatus.map(item => ({ status: item.status, count: item._count._all })),
        awareness,
        awarenessByType: awarenessByType.map(item => ({ type: item.awarenessType, count: item._count._all })),
        boxes,
        openingMinutes,
        monitoringVisits,
        inventoryItems,
        inventoryRequests,
        externalSubmissions,
        externalByStatus: externalByStatus.map(item => ({ status: item.status, count: item._count._all })),
      },
      generatedAt: new Date().toISOString(),
      source: "database",
      scope: allBranches ? "all-branches" : "user-branch",
    })
  } catch (error) {
    console.error("Reports summary failed", error)
    return NextResponse.json({ error: "تعذر تحميل الإحصائيات من قاعدة البيانات." }, { status: 500 })
  }
}
