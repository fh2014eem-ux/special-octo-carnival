"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import type {
  User,
  Operation,
  FieldReport,
  ComplaintBox,
  Analysis,
  FollowUp,
  StockMovement,
  StockRequest,
  Responder,
} from "@/lib/types"
import {
  SEED_USERS,
  SEED_OPERATIONS,
  SEED_FIELD_REPORTS,
  SEED_BOXES,
  SEED_ANALYSES,
  SEED_FOLLOWS,
  SEED_STOCK,
  SEED_STOCK_REQUESTS,
  SEED_RESPONDERS,
} from "@/lib/data/seed"
import { BRANCHES, STATUS } from "@/lib/data/constants"
import { authClient, signIn, signOut, useSession } from "@/lib/auth-client"

const STORAGE_KEY = "sfd-complaints-v1"

interface DataState {
  users: User[]
  operations: Operation[]
  fieldReports: FieldReport[]
  boxes: ComplaintBox[]
  analyses: Analysis[]
  follows: FollowUp[]
  stock: StockMovement[]
  stockRequests: StockRequest[]
  responders: Responder[]
}

const initialData: DataState = {
  users: SEED_USERS,
  operations: SEED_OPERATIONS,
  fieldReports: SEED_FIELD_REPORTS,
  boxes: SEED_BOXES,
  analyses: SEED_ANALYSES,
  follows: SEED_FOLLOWS,
  stock: SEED_STOCK,
  stockRequests: SEED_STOCK_REQUESTS,
  responders: SEED_RESPONDERS,
}

interface StoreContextValue extends DataState {
  ready: boolean
  currentUser: User | null
  isAdmin: boolean
  branchName: string
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  changePassword: (oldPass: string, newPass: string) => Promise<{ ok: boolean; error?: string }>
  // scoped views (respect branch unless admin)
  scopedOperations: Operation[]
  // actions
  addOperation: (op: Partial<Operation> & { type: Operation["type"] }) => Operation
  updateOperation: (id: string, patch: Partial<Operation>) => void
  addFieldReport: (r: Omit<FieldReport, "id" | "activityNo" | "createdAt" | "branch">) => void
  addBox: (b: Omit<ComplaintBox, "id" | "recordNo" | "createdAt" | "branch">) => void
  addAnalysis: (a: Omit<Analysis, "id" | "analysisNo" | "createdAt" | "branch">) => void
  addFollow: (f: Omit<FollowUp, "id" | "followNo" | "createdAt" | "branch">) => void
  addStock: (s: Omit<StockMovement, "id" | "createdAt" | "branch">) => void
  addStockRequest: (s: Omit<StockRequest, "id" | "requestNo" | "createdAt" | "branch" | "status">) => void
  addUser: (u: Omit<User, "active">) => { ok: boolean; error?: string }
  toggleUser: (username: string) => void
}

const StoreContext = createContext<StoreContextValue | null>(null)

function sanitizeLocalData(data: DataState): DataState {
  return {
    ...data,
    // Passwords must never be restored from or written to browser storage.
    users: data.users.map((user) => {
      const safeUser = { ...user }
      delete safeUser.password
      return safeUser
    }),
  }
}

function loadData(): DataState {
  if (typeof window === "undefined") return initialData
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return sanitizeLocalData(initialData)
    const parsed = JSON.parse(raw)
    return sanitizeLocalData({ ...initialData, ...parsed })
  } catch {
    return sanitizeLocalData(initialData)
  }
}

function pad(n: number, len = 4) {
  return String(n).padStart(len, "0")
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<DataState>(initialData)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const { data: authSession, isPending: authPending, refetch } = useSession()

  // hydrate non-sensitive UI data from localStorage on client
  useEffect(() => {
    const d = loadData()
    setData(d)
    // Legacy browser-stored sessions are intentionally discarded.
    try {
      window.localStorage.removeItem("sfd-session-v1")
    } catch {
      /* ignore */
    }
    setReady(true)
  }, [])

  // The server-issued Better Auth session is the only source of signed-in identity.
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

  // persist data
  useEffect(() => {
    if (!ready) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeLocalData(data)))
    } catch {
      /* ignore quota */
    }
  }, [data, ready])

  const isAdmin = currentUser?.role === "مدير النظام" || currentUser?.branch === "الإدارة العامة"

  const branchName = currentUser?.branch ?? ""

  const branchProvince = useMemo(() => {
    const b = Object.values(BRANCHES).find((x) => x.name === branchName)
    return b?.fixedProvince
  }, [branchName])

  const login = useCallback(
    async (username: string, password: string) => {
      const u = username.trim()
      if (!u) return { ok: false, error: "يرجى إدخال اسم المستخدم." }
      if (!password) return { ok: false, error: "يرجى إدخال كلمة المرور." }
      try {
        const result = await signIn.username({ username: u, password })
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
      if (newPass.length < 8 || !/[A-Za-z]/.test(newPass) || !/[0-9]/.test(newPass))
        return { ok: false, error: "كلمة المرور يجب أن تكون 8 خانات على الأقل وتحتوي حروفًا وأرقامًا." }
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

  const scopedOperations = useMemo(() => {
    if (isAdmin) return data.operations
    return data.operations.filter((o) => o.branch === branchName)
  }, [data.operations, isAdmin, branchName])

  const addOperation = useCallback<StoreContextValue["addOperation"]>(
    (op) => {
      const seq = data.operations.length + 1
      const stamp = new Date()
      const yymm = `${String(stamp.getFullYear()).slice(2)}${pad(stamp.getMonth() + 1, 2)}`
      const nowIso = stamp.toISOString()
      const newOp: Operation = {
        id: `op-${Date.now()}`,
        operationNo: `OP-${yymm}-${pad(seq)}`,
        status: STATUS.NEW,
        branch: branchName,
        channel: "", phone: "", name: "", gender: "", capacity: "",
        province: branchProvince ?? "", subject: "", description: "", attachments: [],
        createdAt: nowIso, updatedAt: nowIso,
        ...op,
      }
      setData((d) => ({ ...d, operations: [newOp, ...d.operations] }))
      return newOp
    },
    [data.operations.length, branchName, branchProvince],
  )

  const updateOperation = useCallback<StoreContextValue["updateOperation"]>((id, patch) => {
    setData((d) => ({
      ...d,
      operations: d.operations.map((o) =>
        o.id === id ? { ...o, ...patch, updatedAt: new Date().toISOString() } : o,
      ),
    }))
  }, [])

  const addFieldReport = useCallback<StoreContextValue["addFieldReport"]>(
    (r) => {
      setData((d) => ({
        ...d,
        fieldReports: [
          {
            ...r,
            id: `f-${Date.now()}`,
            activityNo: `FLD-${pad(d.fieldReports.length + 1)}`,
            branch: branchName,
            createdAt: new Date().toISOString(),
          },
          ...d.fieldReports,
        ],
      }))
    },
    [branchName],
  )

  const addBox = useCallback<StoreContextValue["addBox"]>(
    (b) => {
      setData((d) => ({
        ...d,
        boxes: [
          {
            ...b,
            id: `b-${Date.now()}`,
            recordNo: `BOX-${pad(d.boxes.length + 1)}`,
            branch: branchName,
            createdAt: new Date().toISOString(),
          },
          ...d.boxes,
        ],
      }))
    },
    [branchName],
  )

  const addAnalysis = useCallback<StoreContextValue["addAnalysis"]>(
    (a) => {
      setData((d) => ({
        ...d,
        analyses: [
          {
            ...a,
            id: `a-${Date.now()}`,
            analysisNo: `AN-${pad(d.analyses.length + 1)}`,
            branch: branchName,
            createdAt: new Date().toISOString(),
          },
          ...d.analyses,
        ],
      }))
    },
    [branchName],
  )

  const addFollow = useCallback<StoreContextValue["addFollow"]>(
    (f) => {
      setData((d) => ({
        ...d,
        follows: [
          {
            ...f,
            id: `fo-${Date.now()}`,
            followNo: `FU-${pad(d.follows.length + 1)}`,
            branch: branchName,
            createdAt: new Date().toISOString(),
          },
          ...d.follows,
        ],
      }))
    },
    [branchName],
  )

  const addStock = useCallback<StoreContextValue["addStock"]>(
    (s) => {
      setData((d) => ({
        ...d,
        stock: [
          { ...s, id: `s-${Date.now()}`, branch: branchName, createdAt: new Date().toISOString() },
          ...d.stock,
        ],
      }))
    },
    [branchName],
  )

  const addStockRequest = useCallback<StoreContextValue["addStockRequest"]>(
    (s) => {
      setData((d) => ({
        ...d,
        stockRequests: [
          {
            ...s,
            id: `sr-${Date.now()}`,
            requestNo: `REQ-${pad(d.stockRequests.length + 1)}`,
            branch: branchName,
            status: "قيد المراجعة",
            createdAt: new Date().toISOString(),
          },
          ...d.stockRequests,
        ],
      }))
    },
    [branchName],
  )

  const addUser = useCallback<StoreContextValue["addUser"]>(
    (u) => {
      if (data.users.some((x) => x.username === u.username))
        return { ok: false, error: "اسم المستخدم موجود مسبقًا." }
      setData((d) => ({ ...d, users: [...d.users, { ...u, active: true }] }))
      return { ok: true }
    },
    [data.users],
  )

  const toggleUser = useCallback<StoreContextValue["toggleUser"]>((username) => {
    setData((d) => ({
      ...d,
      users: d.users.map((u) => (u.username === username ? { ...u, active: !u.active } : u)),
    }))
  }, [])

  const value: StoreContextValue = {
    ...data,
    ready: ready && !authPending,
    currentUser,
    isAdmin,
    branchName,
    login,
    logout,
    changePassword,
    scopedOperations,
    addOperation,
    updateOperation,
    addFieldReport,
    addBox,
    addAnalysis,
    addFollow,
    addStock,
    addStockRequest,
    addUser,
    toggleUser,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error("useStore must be used within StoreProvider")
  return ctx
}
