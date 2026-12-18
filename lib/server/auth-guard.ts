import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import {
  COMPLAINTS_MANAGER_ROLE,
  SYSTEM_ADMIN_ROLE,
} from "@/lib/data/constants"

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
  return user.role === SYSTEM_ADMIN_ROLE
}

// The only branch-level complaint-management role is the canonical role
// defined in lib/data/constants.ts. Unknown/legacy role labels fail closed.
export function canManageBranchComplaints(user: AuthenticatedUser) {
  return isSystemAdministrator(user) || user.role === COMPLAINTS_MANAGER_ROLE
}
