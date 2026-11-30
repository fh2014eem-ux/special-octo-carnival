import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { buildReportSummary, usingDatabase } from "@/lib/data"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// GET /api/reports — authenticated and scoped to the caller's branch.
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user || session.user.active === false) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول أولاً." }, { status: 401 })
  }

  const isAdmin =
    session.user.role === "مدير النظام" &&
    session.user.branch === "الإدارة العامة"
  const branch =
    typeof session.user.branch === "string" ? session.user.branch.trim() : ""

  if (!isAdmin && !branch) {
    return NextResponse.json({ error: "لا يوجد فرع محدد للحساب." }, { status: 403 })
  }

  const summary = await buildReportSummary(isAdmin ? undefined : branch)
  return NextResponse.json({
    summary,
    generatedAt: new Date().toISOString(),
    source: usingDatabase ? "database" : "memory",
  })
}
