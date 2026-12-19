import { NextResponse } from "next/server"
import { listUsers, usingDatabase } from "@/lib/data"
import {
  canManageBranchComplaints,
  getAuthenticatedUser,
  isSystemAdministrator,
} from "@/lib/server/auth-guard"
import { prisma } from "@/lib/prisma"
import {
  BRANCH_NAMES,
  COMPLAINTS_MANAGER_ROLE,
  DATA_ENTRY_ROLE,
  ROLES,
} from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Only system administrators and the canonical branch complaints manager
// may view the user directory. Non-system administrators remain branch-scoped.
export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canManageBranchComplaints(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية عرض قائمة المستخدمين." }, { status: 403 })
  }
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  // Never present in-memory demo accounts as persisted CHM-SFD accounts.
  if (!usingDatabase) {
    return NextResponse.json(
      { error: "دليل المستخدمين غير متاح: يجب ربط قاعدة PostgreSQL الفعلية أولاً." },
      { status: 503 },
    )
  }

  const users = await listUsers(isSystemAdministrator(user) ? undefined : user.branch)

  return NextResponse.json({
    users,
    permissions: {
      canManageUsers: isSystemAdministrator(user),
      canManageBranchUsers: user.role === COMPLAINTS_MANAGER_ROLE && Boolean(user.branch),
    },
  })
}

export async function PATCH(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  const systemAdmin = isSystemAdministrator(user)
  const branchManager = user.role === COMPLAINTS_MANAGER_ROLE && Boolean(user.branch)
  if (!systemAdmin && !branchManager) {
    return NextResponse.json({ error: "لا تملك صلاحية إدارة حسابات المستخدمين." }, { status: 403 })
  }
  if (!usingDatabase) {
    return NextResponse.json({ error: "إدارة المستخدمين تتطلب قاعدة PostgreSQL فعلية." }, { status: 503 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "بيانات الطلب غير صالحة." }, { status: 400 })
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "بيانات الطلب غير صالحة." }, { status: 400 })
  }

  const input = body as Record<string, unknown>
  const id = typeof input.id === "string" ? input.id.trim() : ""
  if (!id) return NextResponse.json({ error: "معرّف المستخدم مطلوب." }, { status: 400 })
  if (id === user.id) {
    return NextResponse.json({ error: "لا يمكن تعديل حالة حسابك أو صلاحياته من هذه الشاشة." }, { status: 400 })
  }

  const data: { active?: boolean; role?: string; branch?: string } = {}
  if (!systemAdmin && (("role" in input) || ("branch" in input) || !("active" in input))) {
    return NextResponse.json({ error: "مسؤول الشكاوى يستطيع إيقاف أو إعادة تفعيل مدخلي البيانات في فرعه فقط." }, { status: 403 })
  }
  if ("active" in input) {
    if (typeof input.active !== "boolean") {
      return NextResponse.json({ error: "قيمة حالة الحساب غير صالحة." }, { status: 400 })
    }
    data.active = input.active
  }
  if ("role" in input) {
    if (typeof input.role !== "string" || !ROLES.includes(input.role as (typeof ROLES)[number])) {
      return NextResponse.json({ error: "الدور المحدد غير معتمد." }, { status: 400 })
    }
    data.role = input.role
  }
  if ("branch" in input) {
    if (typeof input.branch !== "string" || !BRANCH_NAMES.includes(input.branch)) {
      return NextResponse.json({ error: "الفرع المحدد غير معتمد." }, { status: 400 })
    }
    data.branch = input.branch
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "لم يتم تحديد أي تعديل." }, { status: 400 })
  }

  try {
    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, username: true, role: true, branch: true, active: true },
    })
    if (!target) return NextResponse.json({ error: "الحساب المطلوب غير موجود." }, { status: 404 })
    if (!systemAdmin && (target.branch !== user.branch || target.role !== DATA_ENTRY_ROLE)) {
      return NextResponse.json({ error: "يمكن لمسؤول الفرع إدارة حسابات مدخلي البيانات المرتبطين بفرعه فقط." }, { status: 403 })
    }

    const removesActiveSystemAdmin =
      target.active &&
      target.role === "مدير النظام" &&
      ((data.active === false) || (data.role !== undefined && data.role !== "مدير النظام"))
    if (removesActiveSystemAdmin) {
      const activeAdmins = await prisma.user.count({
        where: { active: true, role: "مدير النظام" },
      })
      if (activeAdmins <= 1) {
        return NextResponse.json(
          { error: "لا يمكن إيقاف أو خفض صلاحية آخر مدير نظام نشط." },
          { status: 409 },
        )
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.user.update({
        where: { id },
        data,
        select: {
          id: true, username: true, name: true, email: true,
          branch: true, role: true, active: true, createdAt: true, updatedAt: true,
        },
      })
      if (data.active === false) {
        await tx.session.deleteMany({ where: { userId: id } })
      }
      await tx.auditLog.create({
        data: {
          operationId: `USER:${id}`,
          action: "USER_ACCOUNT_UPDATED",
          performedBy: `${user.name} (${user.id})`,
          details: JSON.stringify({
            targetUserId: id,
            username: target.username,
            changes: data,
          }),
        },
      })
      return saved
    })

    return NextResponse.json({ user: updated })
  } catch (error) {
    console.error("User account update failed", error)
    return NextResponse.json({ error: "تعذر حفظ تعديلات الحساب. راجع اتصال قاعدة البيانات وسجل الخادم." }, { status: 500 })
  }
}
