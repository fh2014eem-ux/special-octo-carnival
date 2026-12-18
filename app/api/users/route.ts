import { NextResponse } from "next/server"
import { listUsers, usingDatabase } from "@/lib/data"
import {
  canManageBranchComplaints,
  getAuthenticatedUser,
  isSystemAdministrator,
} from "@/lib/server/auth-guard"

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

  return NextResponse.json({ users })
}
