import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { createComplaint, listComplaints } from "@/lib/data"
import { CATEGORIES, PRIORITY_ORDER, STATUS_ORDER } from "@/lib/types"
import type { ComplaintPriority, ComplaintStatus } from "@/lib/types"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// GET is an internal listing endpoint and always requires a server-verified session.
export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const status = searchParams.get("status") ?? undefined
  const category = searchParams.get("category") ?? undefined
  const q = searchParams.get("q") ?? undefined

  const complaints = await listComplaints({
    branch: isSystemAdministrator(user) ? undefined : user.branch,
    status:
      status && STATUS_ORDER.includes(status as ComplaintStatus)
        ? (status as ComplaintStatus)
        : undefined,
    category: category || undefined,
    q: q || undefined,
  })

  return NextResponse.json({ complaints })
}

// POST remains the public beneficiary intake endpoint; it does not expose existing records.
export async function POST(request: Request) {
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "صيغة الطلب غير صحيحة" }, { status: 400 })
  }

  // Public callers cannot choose their branch. Until geographic routing is approved,
  // use a server-side intake branch; fail closed in production if it is not configured.
  const intakeBranch = process.env.CHM_PUBLIC_INTAKE_BRANCH?.trim()
  if (process.env.NODE_ENV === "production" && !intakeBranch) {
    return NextResponse.json(
      { error: "استقبال الشكاوى العامة غير مهيأ بعد. يرجى التواصل مع إدارة النظام." },
      { status: 503 },
    )
  }
  if (process.env.NODE_ENV === "production" && intakeBranch) {
    const configuredBranch = await prisma.user.findFirst({
      where: { branch: intakeBranch, active: true },
      select: { id: true },
    })
    if (!configuredBranch) {
      return NextResponse.json(
        { error: "فرع استقبال الشكاوى المحدد غير معرّف بحساب نشط. يرجى مراجعة إعدادات النظام." },
        { status: 503 },
      )
    }
  }

  const title = String(body.title ?? "").trim()
  const description = String(body.description ?? "").trim()
  const category = String(body.category ?? "").trim()
  const citizenName = String(body.citizenName ?? "").trim()
  const priority = String(body.priority ?? "MEDIUM") as ComplaintPriority

  const errors: Record<string, string> = {}
  if (title.length < 3) errors.title = "العنوان مطلوب (3 أحرف على الأقل)"
  if (description.length < 10) errors.description = "الوصف مطلوب (10 أحرف على الأقل)"
  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) errors.category = "الرجاء اختيار فئة صحيحة"
  if (citizenName.length < 2) errors.citizenName = "اسم مقدم الشكوى مطلوب"
  if (!PRIORITY_ORDER.includes(priority)) errors.priority = "أولوية غير صحيحة"

  if (Object.keys(errors).length > 0) {
    return NextResponse.json({ error: "بيانات غير صحيحة", errors }, { status: 422 })
  }

  const complaint = await createComplaint({
    title,
    description,
    category,
    priority,
    location: body.location ? String(body.location).trim() : null,
    citizenName,
    citizenEmail: body.citizenEmail ? String(body.citizenEmail).trim() : null,
    citizenPhone: body.citizenPhone ? String(body.citizenPhone).trim() : null,
    ...(intakeBranch ? { branch: intakeBranch } : {}),
  })

  return NextResponse.json({ complaint }, { status: 201 })
}
