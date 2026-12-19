import { NextResponse } from "next/server"
import { listUsers, usingDatabase } from "@/lib/data"
import {
  canManageBranchComplaints,
  getAuthenticatedUser,
  isSystemAdministrator,
} from "@/lib/server/auth-guard"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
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


export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })

  const systemAdmin = isSystemAdministrator(user)
  const branchManager = user.role === COMPLAINTS_MANAGER_ROLE && Boolean(user.branch)
  if (!systemAdmin && !branchManager) {
    return NextResponse.json({ error: "إنشاء الحسابات من صلاحية مدير النظام أو مسؤول الشكاوى في فرعه." }, { status: 403 })
  }
  if (!usingDatabase) {
    return NextResponse.json({ error: "إنشاء الحسابات يتطلب قاعدة PostgreSQL فعلية." }, { status: 503 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "بيانات الحساب غير صالحة." }, { status: 400 })
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "بيانات الحساب غير صالحة." }, { status: 400 })
  }

  const input = body as Record<string, unknown>
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 160) : ""
  const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : ""
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : ""
  const password = typeof input.password === "string" ? input.password : ""
  const requestedRole = typeof input.role === "string" ? input.role : DATA_ENTRY_ROLE
  const requestedBranch = typeof input.branch === "string" ? input.branch : ""

  if (name.length < 3) return NextResponse.json({ error: "الاسم الكامل يجب ألا يقل عن 3 أحرف." }, { status: 422 })
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
    return NextResponse.json({ error: "اسم المستخدم يجب أن يكون من 3 إلى 32 حرفاً إنجليزياً صغيراً أو رقماً، ويمكن استخدام النقطة والشرطة." }, { status: 422 })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: "يرجى إدخال بريد إلكتروني صحيح." }, { status: 422 })
  }
  if (password.length < 12 || password.length > 128) {
    return NextResponse.json({ error: "كلمة المرور الأولية يجب أن تتكون من 12 إلى 128 حرفاً." }, { status: 422 })
  }

  const role = systemAdmin ? requestedRole : DATA_ENTRY_ROLE
  const branch = systemAdmin ? requestedBranch : user.branch!
  if (!ROLES.includes(role as (typeof ROLES)[number])) {
    return NextResponse.json({ error: "الدور المحدد غير معتمد." }, { status: 422 })
  }
  if (!BRANCH_NAMES.includes(branch)) {
    return NextResponse.json({ error: "الفرع المحدد غير معتمد." }, { status: 422 })
  }
  if (!systemAdmin && role !== DATA_ENTRY_ROLE) {
    return NextResponse.json({ error: "مسؤول الشكاوى يستطيع إنشاء حساب مدخل بيانات في فرعه فقط." }, { status: 403 })
  }

  let createdUserId = ""
  try {
    const duplicate = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
      select: { id: true, username: true, email: true },
    })
    if (duplicate) {
      const field = duplicate.username === username ? "اسم المستخدم" : "البريد الإلكتروني"
      return NextResponse.json({ error: `يوجد حساب مسجل مسبقاً باستخدام ${field}.` }, { status: 409 })
    }

    // Better Auth performs password hashing and creates the credential account.
    // Public HTTP sign-up is separately blocked in /api/auth/[...all].
    const created = await auth.api.signUpEmail({
      body: { name, email, password, username },
    })
    createdUserId = created.user.id

    const saved = await prisma.$transaction(async (tx) => {
      const account = await tx.user.update({
        where: { id: createdUserId },
        data: { role, branch, active: true },
        select: {
          id: true, username: true, name: true, email: true,
          branch: true, role: true, active: true, createdAt: true, updatedAt: true,
        },
      })
      await tx.auditLog.create({
        data: {
          operationId: `USER:${account.id}`,
          action: "USER_ACCOUNT_CREATED",
          performedBy: `${user.name} (${user.id})`,
          details: JSON.stringify({
            targetUserId: account.id,
            username: account.username,
            role: account.role,
            branch: account.branch,
          }),
        },
      })
      return account
    })

    return NextResponse.json({ user: saved }, { status: 201 })
  } catch {
    // If the profile/audit transaction fails after Better Auth created credentials,
    // remove the incomplete account rather than leaving an unusable partial record.
    if (createdUserId) {
      try {
        await prisma.user.delete({ where: { id: createdUserId } })
      } catch {
        // Preserve the original failure response; no credential data is logged.
      }
    }
    return NextResponse.json({ error: "تعذر إنشاء الحساب. تحقق من عدم تكرار اسم المستخدم أو البريد الإلكتروني واتصال قاعدة البيانات." }, { status: 409 })
  }
}
