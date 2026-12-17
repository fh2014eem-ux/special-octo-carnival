import { headers } from "next/headers"
import { auth } from "@/lib/auth"

export type AuthenticatedUser = {
  id: string
  name: string
  email: string
  username?: string
  role?: string
  branch?: string
  active?: boolean
}

export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  const user = session?.user as AuthenticatedUser | undefined
  if (!user || user.active === false) return null
  return user
}

export function isSystemAdministrator(user: AuthenticatedUser) {
  return user.role === "مدير النظام"
}

export function canManageBranchComplaints(user: AuthenticatedUser) {
  return isSystemAdministrator(user) ||
    user.role === "مسؤول الشكاوى" ||
    user.role === "مسؤول الشكاوى بالفرع"
}
