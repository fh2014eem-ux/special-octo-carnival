import { NextResponse } from "next/server"
import { buildReportSummary, usingDatabase } from "@/lib/data"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const summary = await buildReportSummary(
    isSystemAdministrator(user) ? undefined : user.branch,
  )
  return NextResponse.json({
    summary,
    generatedAt: new Date().toISOString(),
    source: usingDatabase ? "database" : "memory",
  })
}
