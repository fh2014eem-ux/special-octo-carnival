"use client"

import React, { useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

type ManagedUser = {
  id: string
  username: string
  name: string
  email: string
  branch: string
  role: string
  active: boolean
  createdAt?: string
  updatedAt?: string
}

export default function UsersManagementPage() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function loadUsers() {
      setLoading(true)
      setError("")
      try {
        const response = await fetch("/api/users", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          headers: { Accept: "application/json" },
        })
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) {
          throw new Error(
            typeof payload.error === "string"
              ? payload.error
              : "تعذر تحميل قائمة المستخدمين.",
          )
        }
        if (!Array.isArray(payload.users)) {
          throw new Error("استجابة الخادم لقائمة المستخدمين غير صالحة.")
        }
        if (!cancelled) setUsers(payload.users as ManagedUser[])
      } catch (cause) {
        if (!cancelled) {
          setUsers([])
          setError(
            cause instanceof Error
              ? cause.message
              : "حدث خطأ غير متوقع أثناء تحميل المستخدمين.",
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadUsers()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    if (!term) return users
    return users.filter((user) =>
      [user.username, user.name, user.email, user.branch, user.role]
        .some((value) => value?.toLocaleLowerCase().includes(term)),
    )
  }, [users, search])

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 text-right font-sans" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-gray-900">
            إدارة المستخدمين والصلاحيات والنطاق الجغرافي
          </h1>
          <p className="mt-1 text-xs text-gray-500">
            تعرض هذه القائمة الحسابات الفعلية من الخادم، مع مراعاة نطاق الفرع وصلاحية مدير النظام.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((value) => value + 1)}
          disabled={loading}
          className="rounded-lg border px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? "جارٍ التحديث..." : "تحديث القائمة"}
        </button>
      </div>

      <Card>
        <CardHeader className="border-b bg-gray-50 py-3">
          <CardTitle className="text-sm font-bold">المستخدمون المسجلون</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="min-w-60 flex-1">
              <span className="mb-1 block font-semibold text-gray-700">بحث في الحسابات</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث بالاسم أو اسم المستخدم أو الفرع أو الدور..."
                className="w-full rounded-lg border px-3 py-2 text-right outline-none focus:border-blue-500"
              />
            </label>
            <p className="text-gray-600" aria-live="polite">
              {loading ? "يتم تحميل البيانات" : `عدد الحسابات: ${filteredUsers.length} من ${users.length}`}
            </p>
          </div>
          {loading && (
            <p role="status" className="rounded-lg border bg-gray-50 p-4 text-gray-600">
              جارٍ تحميل المستخدمين من قاعدة البيانات...
            </p>
          )}

          {!loading && error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
              {error}
            </p>
          )}

          {!loading && !error && users.length === 0 && (
            <p className="rounded-lg border bg-gray-50 p-4 text-gray-600">
              لا توجد حسابات مستخدمين لعرضها ضمن نطاق صلاحيتك.
            </p>
          )}

          {!loading && !error && users.length > 0 && filteredUsers.length === 0 && (\n            <p className="rounded-lg border bg-gray-50 p-4 text-gray-600">لا توجد نتائج مطابقة لعبارة البحث.</p>\n          )}\n\n          {!loading && !error && filteredUsers.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border bg-white">
                <thead>
                  <tr className="border-b bg-gray-100">
                    <th className="border p-2">#</th>
                    <th className="border p-2">اسم المستخدم</th>
                    <th className="border p-2">الاسم</th>
                    <th className="border p-2">الدور والصلاحية</th>
                    <th className="border p-2">نطاق الفرع</th>
                    <th className="border p-2">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user, index) => (
                    <tr key={user.id} className="border-b">
                      <td className="border p-2 text-center">{index + 1}</td>
                      <td className="border p-2 font-semibold">{user.username}</td>
                      <td className="border p-2">{user.name}</td>
                      <td className="border p-2">{user.role}</td>
                      <td className="border p-2 font-semibold text-blue-700">{user.branch}</td>
                      <td className="border p-2">
                        <span
                          className={
                            user.active
                              ? "rounded bg-emerald-100 px-2 py-1 font-bold text-emerald-800"
                              : "rounded bg-gray-100 px-2 py-1 font-bold text-gray-700"
                          }
                        >
                          {user.active ? "نشط" : "موقوف"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 leading-6 text-amber-800">
            الإضافة والتعديل والإيقاف لم تُفعّل هنا بعد؛ لن تعرض الصفحة نجاحاً وهمياً أو تحفظ تغييرات محلية.
            ستُتاح هذه الإجراءات بعد تجهيز واجهات خادمية آمنة مرتبطة بنظام المصادقة وقاعدة البيانات.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
