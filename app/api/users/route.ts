import { NextResponse } from "next/server"
import { listUsers } from "@/lib/data"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// User list is limited to the caller's branch; system administrators can view all branches.
export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const users = await listUsers()
  const visibleUsers = isSystemAdministrator(user)
    ? users
    : users.filter((item) => item.branch === user.branch)

  return NextResponse.json({ users: visibleUsers })
}
