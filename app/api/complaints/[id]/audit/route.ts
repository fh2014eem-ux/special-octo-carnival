import { NextResponse } from "next/server"
import { getComplaint } from "@/lib/data"
import { prisma } from "@/lib/prisma"
import {
  canManageBranchComplaints,
  getAuthenticatedUser,
  isSystemAdministrator,
} from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Audit history is restricted to authorized complaint managers and the user's branch.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) {
    return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  }
  if (!canManageBranchComplaints(user)) {
    return NextResponse.json({ error: "ليست لديك صلاحية استعراض سجل التدقيق." }, { status: 403 })
  }
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id } = await params
  const complaint = await getComplaint(
    id,
    isSystemAdministrator(user) ? undefined : user.branch,
  )
  if (!complaint) {
    return NextResponse.json({ error: "العملية غير موجودة." }, { status: 404 })
  }

  const entries = await prisma.auditLog.findMany({
    where: { operationId: complaint.id },
    select: {
      id: true,
      action: true,
      performedBy: true,
      timestamp: true,
      details: true,
    },
    orderBy: { timestamp: "desc" },
    take: 200,
  })

  return NextResponse.json({
    operationId: complaint.id,
    auditLog: entries.map((entry) => ({
      ...entry,
      timestamp: entry.timestamp.toISOString(),
    })),
  })
}
