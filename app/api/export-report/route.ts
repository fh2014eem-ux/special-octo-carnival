import { NextRequest, NextResponse } from "next/server"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user)) {
    return NextResponse.json({ error: "تصدير التقارير متاح لمدير النظام فقط حتى اكتمال التصدير المقيد بنطاق الفرع." }, { status: 403 })
  }

  const url = new URL(req.url)
  const format = url.searchParams.get("format") || "word"

  const fullReportText = `
================================================================================
تنبيه: هذا نموذج توضيحي وليس تقريراً تشغيلياً معتمداً.
لم يتم ربط هذا المسار بعد بمصدر بيانات PostgreSQL الفعلي.
================================================================================
`

  if (format === "word") {
    return new NextResponse(fullReportText, {
      headers: {
        "Content-Type": "application/msword; charset=utf-8",
        "Content-Disposition": "attachment; filename=sample-report.doc",
        "Cache-Control": "no-store",
      },
    })
  }
  if (format === "text") {
    return new NextResponse(fullReportText, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": "inline; filename=sample-report.txt",
        "Cache-Control": "no-store",
      },
    })
  }
  return NextResponse.json({ error: "صيغة التقرير غير مدعومة." }, { status: 400 })
}
