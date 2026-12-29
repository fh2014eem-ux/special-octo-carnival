import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canManageBranchComplaints, getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canManageBranchComplaints(user)) return NextResponse.json({ error: "لا تملك صلاحية إسناد الإحالات." }, { status: 403 })
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  const users = await prisma.user.findMany({
    where: { active: true, ...(isSystemAdministrator(user) ? {} : { branch: user.branch }) },
    select: { id: true, name: true, username: true, role: true, branch: true },
    orderBy: [{ branch: "asc" }, { name: "asc" }],
  })
  return NextResponse.json({ users })
}
