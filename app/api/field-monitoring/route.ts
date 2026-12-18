import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

function value(input: unknown, max = 5000) {
  return typeof input === "string" ? input.trim().slice(0, max) : ""
}

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  try {
    const records = await prisma.fieldMonitoringVisit.findMany({
      where: isSystemAdministrator(user) ? {} : { branch: { in: branchNames(user.branch || "") } },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true, projectNumber: true, projectName: true, visitStartDate: true,
        visitEndDate: true, location: true, team: true, goal: true, result: true, createdAt: true,
      },
    })
    return NextResponse.json({ items: records })
  } catch (error) {
    console.error("Field monitoring listing failed", error)
    return NextResponse.json({ error: "تعذر جلب تقارير المتابعة الميدانية." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  const allowedRoles = [DATA_ENTRY_ROLE, COMPLAINTS_MANAGER_ROLE, SYSTEM_ADMIN_ROLE]
  if (!user.role || !allowedRoles.includes(user.role as (typeof allowedRoles)[number])) {
    return NextResponse.json({ error: "لا تملك صلاحية تسجيل تقارير المتابعة." }, { status: 403 })
  }

  const branch = user.branch || (isSystemAdministrator(user) ? "الإدارة العامة" : "")
  if (!branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  let payload: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    payload = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "بيانات التقرير غير صحيحة." }, { status: 400 })
  }

  const projectNumber = value(payload.projectNumber, 100)
  const result = value(payload.result, 10000)
  const team = value(payload.team, 500)
  const dateValue = value(payload.visitDate, 30)
  if (!projectNumber || result.length < 5 || !team) {
    return NextResponse.json({ error: "رقم المشروع واسم المنفذ ونتائج المتابعة حقول مطلوبة." }, { status: 422 })
  }
  const visitDate = dateValue ? new Date(dateValue) : new Date()
  if (Number.isNaN(visitDate.getTime())) return NextResponse.json({ error: "تاريخ المتابعة غير صحيح." }, { status: 422 })

  const project = await prisma.chmReferenceProject.findUnique({
    where: { projectNumber },
    select: { projectNumber: true, projectName: true, branch: true, active: true },
  })
  if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط في السجل المركزي." }, { status: 422 })
  if (!isSystemAdministrator(user) && project.branch && !branchNames(branch).includes(project.branch)) {
    return NextResponse.json({ error: "المشروع لا يتبع نطاق فرعك." }, { status: 403 })
  }

  try {
    const record = await prisma.$transaction(async tx => {
      const created = await tx.fieldMonitoringVisit.create({
        data: {
          projectNumber: project.projectNumber,
          projectName: project.projectName,
          visitStartDate: visitDate,
          visitEndDate: visitDate,
          location: value(payload.location, 500) || null,
          team,
          goal: value(payload.goal, 2000) || "متابعة ميدانية للمشروع",
          result,
          branch,
          createdById: user.id,
          createdByName: user.name,
        },
        select: {
          id: true, projectNumber: true, projectName: true, visitStartDate: true,
          visitEndDate: true, location: true, team: true, goal: true, result: true, createdAt: true,
        },
      })
      await tx.auditLog.create({
        data: {
          operationId: created.id,
          action: "FIELD_MONITORING_VISIT_CREATED",
          performedBy: user.id,
          details: JSON.stringify({ projectNumber: created.projectNumber, visitDate: visitDate.toISOString() }),
        },
      })
      return created
    })
    return NextResponse.json({ message: "تم حفظ تقرير المتابعة مركزياً.", item: record }, { status: 201 })
  } catch (error) {
    console.error("Field monitoring create failed", error)
    return NextResponse.json({ error: "تعذر حفظ تقرير المتابعة في قاعدة البيانات." }, { status: 500 })
  }
}
