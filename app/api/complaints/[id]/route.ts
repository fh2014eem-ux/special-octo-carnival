import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getComplaint, updateComplaint } from "@/lib/data"
import { PRIORITY_ORDER, STATUS_ORDER } from "@/lib/types"
import type { ComplaintPriority, ComplaintStatus } from "@/lib/types"
import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function getAccessScope(user: { role?: string | null; branch?: string | null }) {
  const isAdmin = user.role === "مدير النظام" && user.branch === "الإدارة العامة"
  const branch = typeof user.branch === "string" ? user.branch.trim() : ""
  return { isAdmin, branch }
}

// GET /api/complaints/[id] — only the owner branch or system administrator may read.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user || session.user.active === false) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول أولاً." }, { status: 401 })
  }

  const scope = getAccessScope(session.user)
  if (!scope.isAdmin && !scope.branch) {
    return NextResponse.json({ error: "لا يوجد فرع محدد للحساب." }, { status: 403 })
  }

  const { id } = await params
  const complaint = await getComplaint(id, scope.isAdmin ? undefined : scope.branch)
  if (!complaint) {
    return NextResponse.json({ error: "الشكوى غير موجودة" }, { status: 404 })
  }
  return NextResponse.json({ complaint })
}

// PATCH /api/complaints/[id] — updates are restricted to the same branch.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user || session.user.active === false) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول أولاً." }, { status: 401 })
  }

  const scope = getAccessScope(session.user)
  if (!scope.isAdmin && !scope.branch) {
    return NextResponse.json({ error: "لا يوجد فرع محدد للحساب." }, { status: 403 })
  }

  const { id } = await params
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "صيغة الطلب غير صحيحة" }, { status: 400 })
  }

  const status = body.status as ComplaintStatus | undefined
  const priority = body.priority as ComplaintPriority | undefined

  if (status && !STATUS_ORDER.includes(status)) {
    return NextResponse.json({ error: "حالة غير صحيحة" }, { status: 422 })
  }
  if (priority && !PRIORITY_ORDER.includes(priority)) {
    return NextResponse.json({ error: "أولوية غير صحيحة" }, { status: 422 })
  }

  const assignedToId =
    body.assignedToId === undefined
      ? undefined
      : body.assignedToId === null || body.assignedToId === ""
        ? null
        : String(body.assignedToId)

  if (assignedToId) {
    const assignedUser = await prisma.user.findFirst({
      where: {
        id: assignedToId,
        active: true,
        ...(scope.isAdmin ? {} : { branch: scope.branch }),
      },
      select: { id: true },
    })
    if (!assignedUser) {
      return NextResponse.json({
        error: "المستخدم المحدد غير موجود أو لا ينتمي إلى فرعك.",
      }, { status: 422 })
    }
  }

  const updated = await updateComplaint(
    id,
    { status, priority, assignedToId },
    scope.isAdmin ? undefined : scope.branch,
  )

  if (!updated) {
    return NextResponse.json({ error: "الشكوى غير موجودة" }, { status: 404 })
  }
  return NextResponse.json({ complaint: updated })
}
