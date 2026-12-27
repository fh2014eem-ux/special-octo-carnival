import { NextResponse } from "next/server"
import { POST as receiveSubmission } from "@/app/api/intake/submissions/route"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Same-origin public website adapter. The integration secret remains server-side.
export async function POST(request: Request) {
  const key = process.env.CHM_PUBLIC_INTAKE_API_KEY
  if (!key) return NextResponse.json({ error: "استقبال رابط الشكاوى غير مهيأ في هذه البيئة." }, { status: 503 })
  const headers = new Headers(request.headers)
  headers.set("x-chm-intake-key", key)
  headers.delete("x-chm-team-key")
  headers.delete("x-chm-intake-channel")
  return receiveSubmission(new Request(request, { headers }))
}
