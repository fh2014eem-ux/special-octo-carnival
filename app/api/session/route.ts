import { NextResponse } from "next/server"
import { getAuthenticatedUser } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      role: user.role || "",
      branch: user.branch || "",
    },
  }, { headers: { "Cache-Control": "no-store" } })
}
