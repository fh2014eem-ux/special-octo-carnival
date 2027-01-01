import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Mobile clients must consume only centrally approved and activated grants.
export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  try {
    const grants = await prisma.projectPermissionRequest.findMany({
      where: { userId: user.id, status: "APPROVED", activatedAt: { not: null } },
      orderBy: { activatedAt: "desc" },
      select: {
        id: true, projectNumber: true, modules: true, activatedAt: true,
        project: { select: { projectName: true, active: true } },
      },
    })
    return NextResponse.json({
      permissions: grants.filter(grant => grant.project.active).map(grant => ({
        requestId: grant.id, projectNumber: grant.projectNumber,
        projectName: grant.project.projectName, modules: grant.modules, activatedAt: grant.activatedAt,
      })),
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("Mobile permission lookup failed", error)
    return NextResponse.json({ error: "تعذر جلب صلاحيات تطبيق الهاتف المعتمدة." }, { status: 500 })
  }
}
