"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import type { User } from "@/lib/types"
import { authClient, signIn, signOut, useSession } from "@/lib/auth-client"

interface AuthContextValue {
  ready: boolean
  currentUser: User | null
  isAdmin: boolean
  branchName: string
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  changePassword: (oldPass: string, newPass: string) => Promise<{ ok: boolean; error?: string }>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const { data: authSession, isPending: authPending, refetch } = useSession()

  useEffect(() => {
    if (!authPending) setReady(true)
  }, [authPending])

  useEffect(() => {
    const sessionUser = authSession?.user
    if (!sessionUser) {
      setCurrentUser(null)
      return
    }

    const accountIsActive = (sessionUser as { active?: boolean }).active
    if (accountIsActive === false) {
      setCurrentUser(null)
      void signOut()
      return
    }

    setCurrentUser({
      id: sessionUser.id,
      username: sessionUser.username ?? "",
      name: sessionUser.name,
      email: sessionUser.email ?? "",
      branch: sessionUser.branch ?? "",
      role: sessionUser.role ?? "مدخل بيانات",
      active: sessionUser.active !== false,
    })
  }, [authSession])

  const isAdmin = currentUser?.role === "مدير النظام"
  const branchName = currentUser?.branch ?? ""

  const login = useCallback(
    async (username: string, password: string) => {
      const normalizedUsername = username.trim()
      if (!normalizedUsername) return { ok: false, error: "يرجى إدخال اسم المستخدم." }
      if (!password) return { ok: false, error: "يرجى إدخال كلمة المرور." }

      try {
        const result = await signIn.username({ username: normalizedUsername, password })
        if (result.error) {
          return { ok: false, error: "اسم المستخدم أو كلمة المرور غير صحيحة، أو أن الحساب غير مهيأ للدخول." }
        }
        await refetch()
        return { ok: true }
      } catch {
        return { ok: false, error: "تعذر الاتصال بخدمة تسجيل الدخول. تحقق من اتصال الخادم ثم أعد المحاولة." }
      }
    },
    [refetch],
  )

  const logout = useCallback(async () => {
    try {
      await signOut()
    } finally {
      setCurrentUser(null)
    }
  }, [])

  const changePassword = useCallback(
    async (oldPass: string, newPass: string) => {
      if (!currentUser) return { ok: false, error: "لا توجد جلسة." }
      if (!oldPass) return { ok: false, error: "يرجى إدخال كلمة المرور الحالية." }
      if (newPass.length < 8 || !/[A-Za-z]/.test(newPass) || !/[0-9]/.test(newPass)) {
        return { ok: false, error: "كلمة المرور يجب أن تكون 8 خانات على الأقل وتحتوي حروفًا وأرقامًا." }
      }

      try {
        const result = await authClient.changePassword({
          currentPassword: oldPass,
          newPassword: newPass,
          revokeOtherSessions: true,
        })
        if (result.error) {
          return {
            ok: false,
            error: result.error.status === 401
              ? "كلمة المرور الحالية غير صحيحة."
              : "تعذر تغيير كلمة المرور. يرجى المحاولة لاحقاً.",
          }
        }
        return { ok: true }
      } catch {
        return { ok: false, error: "تعذر الاتصال بخدمة المصادقة. لم يتم تغيير كلمة المرور." }
      }
    },
    [currentUser],
  )

  const value: AuthContextValue = {
    ready: ready && !authPending,
    currentUser,
    isAdmin,
    branchName,
    login,
    logout,
    changePassword,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used within AuthProvider")
  return context
}
