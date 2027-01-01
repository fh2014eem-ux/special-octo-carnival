import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const ALLOWED_MODULES = new Set(["FIELD_ADMINISTRATION", "AWARENESS_REPORT", "BOX_OPENING_MINUTES", "MONITORING", "OTHER"])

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
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  const status = new URL(request.url).searchParams.get("status") || "PENDING"
  if (!["PENDING", "APPROVED", "REJECTED", "ALL"].includes(status)) return NextResponse.json({ error: "حالة الطلب غير صحيحة." }, { status: 422 })
  const reviewer = canReview(user.role)
  const items = await prisma.projectPermissionRequest.findMany({
    where: {
      ...(status === "ALL" ? {} : { status }),
      ...(reviewer
        ? (isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE ? {} : { project: { branch: { in: branchNames(user.branch || "") } } })
        : { OR: [{ userId: user.id }, { requestedById: user.id }] }),
    },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: {
      id: true, projectNumber: true, userId: true, requestedById: true, modules: true,
      status: true, reviewedById: true, reviewedAt: true, reviewNotes: true, activatedAt: true, createdAt: true,
      project: { select: { projectName: true, branch: true } },
      user: { select: { name: true, username: true } },
      requestedBy: { select: { name: true } },
      reviewedBy: { select: { name: true } },
      events: { orderBy: { createdAt: "asc" }, select: { action: true, performedBy: true, details: true, createdAt: true } },
    },
  })
  return NextResponse.json({ items, canReview: reviewer })
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "صيغة طلب الصلاحيات غير صحيحة." }, { status: 400 })
  }

  const projectNumber = typeof body.projectNumber === "string" ? body.projectNumber.trim() : ""
  const targetUserId = typeof body.userId === "string" ? body.userId.trim() : user.id
  const modules = Array.isArray(body.modules) ? Array.from(new Set(body.modules.filter((item): item is string => typeof item === "string"))) : []
  if (!projectNumber || targetUserId !== user.id || !modules.length || modules.some(module => !ALLOWED_MODULES.has(module))) {
    return NextResponse.json({ error: "اختر مشروعك والوحدات المطلوبة. لا يمكن تقديم طلب نيابة عن مستخدم آخر." }, { status: 422 })
  }

  try {
    const project = await prisma.chmReferenceProject.findUnique({
      where: { projectNumber },
      select: { projectNumber: true, branch: true, active: true },
    })
    if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط." }, { status: 404 })
    if (!isSystemAdministrator(user) && project.branch && !branchNames(user.branch || "").includes(project.branch)) {
      return NextResponse.json({ error: "المشروع خارج نطاق فرعك." }, { status: 403 })
    }
    const membership = await prisma.projectTeamAssignment.findFirst({
      where: { projectNumber, userId: user.id, active: true },
      select: { id: true },
    })
    if (!membership && !isSystemAdministrator(user) && !canReview(user.role)) {
      return NextResponse.json({ error: "لا يمكن طلب صلاحيات لهذا المشروع قبل ربط حسابك بفريق المشروع المعتمد." }, { status: 403 })
    }
    const existing = await prisma.projectPermissionRequest.findFirst({
      where: { projectNumber, userId: user.id, status: "PENDING" },
      select: { id: true },
    })
    if (existing) return NextResponse.json({ error: "يوجد طلب صلاحيات قيد المراجعة لهذا المشروع." }, { status: 409 })

    const item = await prisma.$transaction(async tx => {
      const created = await tx.projectPermissionRequest.create({
        data: { projectNumber, userId: user.id, requestedById: user.id, modules: modules as never, status: "PENDING" },
        select: { id: true, projectNumber: true, userId: true, modules: true, status: true, createdAt: true },
      })
      await tx.projectPermissionRequestEvent.create({
        data: { requestId: created.id, action: "REQUESTED", performedBy: user.id, details: { modules } },
      })
      return created
    })
    return NextResponse.json({ item }, { status: 201 })
  } catch (error) {
    console.error("Project permission request failed", error)
    return NextResponse.json({ error: "تعذر إرسال طلب الصلاحيات إلى الاستقبال المركزي." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canReview(user.role)) return NextResponse.json({ error: "اعتماد صلاحيات فريق المشروع متاح لمسؤولي المراجعة المركزيين فقط." }, { status: 403 })
  if (!isSystemAdministrator(user) && user.role !== GENERAL_ADMIN_ROLE && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "صيغة قرار المراجعة غير صحيحة." }, { status: 400 })
  }
  const requestId = typeof body.requestId === "string" ? body.requestId.trim() : ""
  const decision = typeof body.decision === "string" ? body.decision : ""
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 3000) : ""
  if (!requestId || !["APPROVE", "REJECT"].includes(decision) || (decision === "REJECT" && !notes)) {
    return NextResponse.json({ error: "حدد الطلب والقرار، واذكر سبب الرفض." }, { status: 422 })
  }

  try {
    const existing = await prisma.projectPermissionRequest.findFirst({
      where: {
        id: requestId,
        ...(isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE ? {} : { project: { branch: { in: branchNames(user.branch || "") } } }),
      },
      select: { id: true, status: true, projectNumber: true, userId: true, modules: true },
    })
    if (!existing) return NextResponse.json({ error: "طلب الصلاحيات غير موجود أو خارج نطاق فرعك." }, { status: 404 })
    if (decision === "APPROVE") {
      const membership = await prisma.projectTeamAssignment.findFirst({
        where: { projectNumber: existing.projectNumber, userId: existing.userId, active: true },
        select: { id: true },
      })
      const targetUser = await prisma.user.findFirst({ where: { id: existing.userId, active: true }, select: { id: true } })
      if (!membership || !targetUser) {
        return NextResponse.json({ error: "تعذر الاعتماد: عضوية المستفيد في فريق المشروع أو حسابه لم يعد نشطاً." }, { status: 409 })
      }
    }
    const status = decision === "APPROVE" ? "APPROVED" : "REJECTED"
    const reviewedAt = new Date()
    const updated = await prisma.$transaction(async tx => {
      const claim = await tx.projectPermissionRequest.updateMany({
        where: { id: requestId, status: "PENDING" },
        data: {
          status, reviewedById: user.id, reviewedAt,
          reviewNotes: notes || null,
          activatedAt: decision === "APPROVE" ? reviewedAt : null,
        },
      })
      if (claim.count !== 1) return null
      const item = await tx.projectPermissionRequest.findUnique({
        where: { id: requestId },
        select: { id: true, projectNumber: true, userId: true, modules: true, status: true, reviewedById: true, reviewedAt: true, reviewNotes: true, activatedAt: true },
      })
      if (!item) return null
      await tx.projectPermissionRequestEvent.create({
        data: { requestId, action: status, performedBy: user.id, details: { notes: notes || null, modules: existing.modules } },
      })
      return item
    })
    if (!updated) return NextResponse.json({ error: "تمت مراجعة الطلب بواسطة مستخدم آخر. حدّث القائمة." }, { status: 409 })
    return NextResponse.json({ item: updated })
  } catch (error) {
    console.error("Project permission review failed", error)
    return NextResponse.json({ error: "تعذر حفظ قرار طلب الصلاحيات." }, { status: 500 })
  }
}
