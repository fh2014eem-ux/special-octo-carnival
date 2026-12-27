import { NextResponse } from "next/server"
import { listComplaints } from "@/lib/data"
import { STATUS_ORDER } from "@/lib/types"
import type { ComplaintStatus } from "@/lib/types"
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

// Public submissions must pass through the central review queue. Keep this legacy
// endpoint read-only for compatibility; the public form uses /api/public/complaints.
export async function POST(_request: Request) {
  return NextResponse.json(
    { error: "تم نقل استقبال الشكاوى إلى نموذج الاستقبال المركزي. استخدم صفحة /complaints/new لإرسال الطلب." },
    { status: 410 },
  )
}
