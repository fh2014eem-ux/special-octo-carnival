import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? Array.from(new Set([branch, configured.key, configured.name])) : [branch]
}

function canReview(role?: string) {
  return [COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(role as never)
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && user.role !== GENERAL_ADMIN_ROLE && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  const projectNumber = (new URL(request.url).searchParams.get("projectNumber") || "").trim()
  if (!projectNumber) return NextResponse.json({ error: "رقم المشروع مطلوب." }, { status: 422 })

  try {
    const project = await prisma.chmReferenceProject.findUnique({
      where: { projectNumber },
      select: { projectNumber: true, projectName: true, branch: true, active: true },
    })
    if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط." }, { status: 404 })
    if (!isSystemAdministrator(user) && user.role !== GENERAL_ADMIN_ROLE && project.branch && !branchNames(user.branch || "").includes(project.branch)) {
      return NextResponse.json({ error: "المشروع خارج نطاق فرعك." }, { status: 403 })
    }

    const assignments = await prisma.projectTeamAssignment.findMany({
      where: { projectNumber, active: true },
      orderBy: [{ role: { roleName: "asc" } }, { fullName: "asc" }],
      select: {
        id: true, projectNumber: true, userId: true, staffCode: true, fullName: true,
        phone: true, activeFrom: true, activeTo: true, notes: true,
        role: { select: { roleCode: true, roleName: true, recommendedMinimum: true, recommendedMaximum: true } },
      },
    })
    const roles = await prisma.projectTeamRole.findMany({
      where: { active: true },
      orderBy: { roleName: "asc" },
      select: { id: true, roleCode: true, roleName: true, recommendedMinimum: true, recommendedMaximum: true },
    })
    return NextResponse.json({ project, roles, members: assignments })
  } catch (error) {
    console.error("Project team lookup failed", error)
    return NextResponse.json({ error: "تعذر جلب فريق المشروع." }, { status: 500 })
  }
}
