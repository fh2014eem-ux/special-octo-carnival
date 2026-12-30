import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const DEPARTMENTS = ["OPERATIONS", "FIELD_ADMINISTRATION", "COMPLAINT_BOXES"] as const
const STATUSES = ["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

function textValue(input: unknown, max = 5000) {
  return typeof input === "string" ? input.trim().slice(0, max) : ""
}

type AuthenticatedUser = NonNullable<Awaited<ReturnType<typeof getAuthenticatedUser>>>

function scopedWhere(user: AuthenticatedUser) {
  return isSystemAdministrator(user) ? {} : { branch: { in: branchNames(user.branch || "") } }
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  const params = new URL(request.url).searchParams
  const department = params.get("department") || ""
  const status = params.get("status") || ""
  const search = (params.get("q") || "").trim()
  const where = {
    ...scopedWhere(user),
    ...(DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number]) ? { department } : {}),
    ...(STATUSES.includes(status as (typeof STATUSES)[number]) ? { status } : {}),
    ...(search ? { OR: [
      { actionType: { contains: search, mode: "insensitive" as const } },
      { description: { contains: search, mode: "insensitive" as const } },
      { projectNumber: { contains: search, mode: "insensitive" as const } },
      { projectName: { contains: search, mode: "insensitive" as const } },
      { executor: { contains: search, mode: "insensitive" as const } },
    ] } : {}),
  }

  try {
    const [items, grouped, total] = await Promise.all([
      prisma.correctiveAction.findMany({
        where,
        orderBy: [{ actionDate: "desc" }, { createdAt: "desc" }],
        take: 500,
        select: {
          id: true, department: true, actionType: true, actionDate: true, executor: true,
          description: true, analysis: true, recommendation: true, proposal: true,
          projectNumber: true, projectName: true, branch: true, status: true, createdAt: true,
        },
      }),
      prisma.correctiveAction.groupBy({
        by: ["department", "status"],
        where: scopedWhere(user),
        _count: { _all: true },
      }),
      prisma.correctiveAction.count({ where: scopedWhere(user) }),
    ])
    return NextResponse.json({ items, stats: { total, grouped } })
  } catch (error) {
    console.error("Corrective actions listing failed", error)
    return NextResponse.json({ error: "تعذر تحميل سجل الإجراءات التصحيحية." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  const allowedRoles = [DATA_ENTRY_ROLE, COMPLAINTS_MANAGER_ROLE, SYSTEM_ADMIN_ROLE]
  if (!user.role || !allowedRoles.includes(user.role as (typeof allowedRoles)[number])) {
    return NextResponse.json({ error: "لا تملك صلاحية تسجيل إجراء تصحيحي." }, { status: 403 })
  }
  const branch = user.branch || (isSystemAdministrator(user) ? "الإدارة العامة" : "")
  if (!branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  let payload: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    payload = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "بيانات الإجراء التصحيحي غير صحيحة." }, { status: 400 })
  }

  const department = textValue(payload.department, 40)
  const actionType = textValue(payload.actionType, 250)
  const executor = textValue(payload.executor, 250)
  const description = textValue(payload.description, 10000)
  const actionDateValue = textValue(payload.actionDate, 40)
  const projectNumber = textValue(payload.projectNumber, 100)
  if (!DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number]) || !actionType || !executor || description.length < 5 || !actionDateValue) {
    return NextResponse.json({ error: "القسم ونوع الإجراء والتاريخ والمنفذ والوصف حقول مطلوبة." }, { status: 422 })
  }
  const actionDate = new Date(actionDateValue)
  if (Number.isNaN(actionDate.getTime())) return NextResponse.json({ error: "تاريخ الإجراء غير صحيح." }, { status: 422 })

  let project: { projectNumber: string; projectName: string; branch: string } | null = null
  if (projectNumber) {
    project = await prisma.chmReferenceProject.findUnique({
      where: { projectNumber },
      select: { projectNumber: true, projectName: true, branch: true },
    })
    if (!project) return NextResponse.json({ error: "المشروع غير موجود في السجل المرجعي." }, { status: 422 })
    if (!isSystemAdministrator(user) && project.branch && !branchNames(branch).includes(project.branch)) {
      return NextResponse.json({ error: "المشروع لا يتبع نطاق فرعك." }, { status: 403 })
    }
  }

  try {
    const item = await prisma.$transaction(async tx => {
      const created = await tx.correctiveAction.create({
        data: {
          department, actionType, actionDate, executor, description,
          analysis: textValue(payload.analysis, 10000) || null,
          recommendation: textValue(payload.recommendation, 10000) || null,
          proposal: textValue(payload.proposal, 10000) || null,
          projectNumber: project?.projectNumber || null,
          projectName: project?.projectName || null,
          branch, createdById: user.id, createdByName: user.name,
        },
      })
      await tx.auditLog.create({
        data: {
          operationId: created.id,
          action: "CORRECTIVE_ACTION_CREATED",
          performedBy: user.id,
          details: JSON.stringify({ department, actionType, projectNumber: project?.projectNumber || null }),
        },
      })
      return created
    })
    return NextResponse.json({ message: "تم تسجيل الإجراء التصحيحي.", item }, { status: 201 })
  } catch (error) {
    console.error("Corrective action create failed", error)
    return NextResponse.json({ error: "تعذر حفظ الإجراء التصحيحي." }, { status: 500 })
  }
}
