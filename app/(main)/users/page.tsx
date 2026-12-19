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
  const [canManageUsers, setCanManageUsers] = useState(false)
  const [canManageBranchUsers, setCanManageBranchUsers] = useState(false)
  const [savingId, setSavingId] = useState("")
  const [actionError, setActionError] = useState("")
  const [drafts, setDrafts] = useState<Record<string, { role: string; branch: string }>>({})
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState("")
  const [createDraft, setCreateDraft] = useState({
    name: "", username: "", email: "", password: "",
    role: "مدخل بيانات", branch: "الإدارة العامة",
  })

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
        if (!cancelled) {
          const loadedUsers = payload.users as ManagedUser[]
          setUsers(loadedUsers)
          setCanManageUsers(payload.permissions?.canManageUsers === true)
          setCanManageBranchUsers(payload.permissions?.canManageBranchUsers === true)
          setDrafts(Object.fromEntries(loadedUsers.map(user => [user.id, { role: user.role, branch: user.branch }])))
        }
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

  async function updateUser(id: string, changes: { active?: boolean; role?: string; branch?: string }) {
    setSavingId(id)
    setActionError("")
    try {
      const response = await fetch("/api/users", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ id, ...changes }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "تعذر حفظ التعديل.")
      const saved = payload.user as ManagedUser
      setUsers(current => current.map(item => item.id === id ? saved : item))
      setDrafts(current => ({ ...current, [id]: { role: saved.role, branch: saved.branch } }))
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "حدث خطأ أثناء حفظ الحساب.")
    } finally {
      setSavingId("")
    }
  }


  async function createAccount() {
    setCreating(true)
    setCreateError("")
    try {
      const response = await fetch("/api/users", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(createDraft),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "تعذر إنشاء الحساب.")
      const saved = payload.user as ManagedUser
      setUsers(current => [...current, saved].sort((a, b) => a.name.localeCompare(b.name, "ar")))
      setDrafts(current => ({ ...current, [saved.id]: { role: saved.role, branch: saved.branch } }))
      setCreateDraft({ name: "", username: "", email: "", password: "", role: "مدخل بيانات", branch: "الإدارة العامة" })
      setShowCreateForm(false)
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : "حدث خطأ أثناء إنشاء الحساب.")
    } finally {
      setCreating(false)
    }
  }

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
        <div className="flex flex-wrap gap-2">
        {(canManageUsers || canManageBranchUsers) && (
          <button
            type="button"
            onClick={() => { setShowCreateForm(value => !value); setCreateError("") }}
            className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
          >{showCreateForm ? "إغلاق نموذج الإنشاء" : "إنشاء حساب مستخدم"}</button>
        )}
        <button
          type="button"
          onClick={() => setReloadKey((value) => value + 1)}
          disabled={loading}
          className="rounded-lg border px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? "جارٍ التحديث..." : "تحديث القائمة"}
        </button>
        </div>
      </div>

      {showCreateForm && (canManageUsers || canManageBranchUsers) && (
        <Card>
          <CardHeader className="border-b bg-blue-50 py-3">
            <CardTitle className="text-sm font-bold">إنشاء حساب مستخدم جديد</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-4 text-xs">
            <p className="leading-6 text-gray-600">
              سيتم إنشاء الحساب في قاعدة البيانات مع كلمة مرور مجزأة عبر خدمة المصادقة، وتسجيل العملية في سجل التدقيق. لا يُسمح بالتسجيل الذاتي.
            </p>
            {createError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">{createError}</p>}
            <form onSubmit={event => { event.preventDefault(); void createAccount() }} className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="font-semibold">الاسم الكامل
                <input required minLength={3} maxLength={160} value={createDraft.name} onChange={event => setCreateDraft(current => ({ ...current, name: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" />
              </label>
              <label className="font-semibold">اسم المستخدم
                <input required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,31}" autoComplete="off" value={createDraft.username} onChange={event => setCreateDraft(current => ({ ...current, username: event.target.value.toLowerCase() }))} className="mt-1 w-full rounded-lg border px-3 py-2 text-left font-normal" dir="ltr" />
                <span className="mt-1 block text-[10px] font-normal text-gray-500">3–32 حرفاً إنجليزياً أو رقماً، مع السماح بالنقطة والشرطة.</span>
              </label>
              <label className="font-semibold">البريد الإلكتروني
                <input required type="email" maxLength={254} autoComplete="off" value={createDraft.email} onChange={event => setCreateDraft(current => ({ ...current, email: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 text-left font-normal" dir="ltr" />
              </label>
              <label className="font-semibold">كلمة المرور الأولية
                <input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={createDraft.password} onChange={event => setCreateDraft(current => ({ ...current, password: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2 text-left font-normal" dir="ltr" />
                <span className="mt-1 block text-[10px] font-normal text-gray-500">12 حرفاً على الأقل. سلّمها للمستخدم عبر قناة آمنة.</span>
              </label>
              {canManageUsers ? (
                <>
                  <label className="font-semibold">الدور والصلاحية
                    <select value={createDraft.role} onChange={event => setCreateDraft(current => ({ ...current, role: event.target.value }))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-normal">
                      <option value="مدخل بيانات">مدخل بيانات</option>
                      <option value="مسؤول شكاوى وامتثال">مسؤول شكاوى وامتثال</option>
                      <option value="إدارة عامة">إدارة عامة</option>
                      <option value="مدير النظام">مدير النظام</option>
                    </select>
                  </label>
                  <label className="font-semibold">الفرع
                    <select value={createDraft.branch} onChange={event => setCreateDraft(current => ({ ...current, branch: event.target.value }))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-normal">
                      {["الإدارة العامة", "فرع تعز", "فرع عدن", "فرع المكلا", "مكتب مأرب", "فرع صنعاء", "فرع عمران", "فرع حجة", "فرع الحديدة", "فرع إب"].map(branch => <option key={branch} value={branch}>{branch}</option>)}
                    </select>
                  </label>
                </>
              ) : (
                <div className="rounded-lg border bg-gray-50 p-3 leading-6 text-gray-700 md:col-span-2">
                  الدور: <strong>مدخل بيانات</strong> — الفرع: <strong>فرع حسابك الحالي</strong>. لا يمكن لمسؤول الشكاوى إنشاء حساب بصلاحيات إدارية أو لفرع آخر.
                </div>
              )}
              <div className="flex flex-wrap gap-2 md:col-span-2">
                <button type="submit" disabled={creating} className="rounded-lg bg-blue-900 px-5 py-2 font-bold text-white disabled:opacity-50">{creating ? "جارٍ إنشاء الحساب..." : "إنشاء الحساب وحفظه"}</button>
                <button type="button" disabled={creating} onClick={() => setShowCreateForm(false)} className="rounded-lg border px-5 py-2 font-bold text-gray-700 disabled:opacity-50">إلغاء</button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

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

          {!loading && actionError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">{actionError}</p>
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

          {!loading && !error && users.length > 0 && filteredUsers.length === 0 && (
            <p className="rounded-lg border bg-gray-50 p-4 text-gray-600">لا توجد نتائج مطابقة لعبارة البحث.</p>
          )}

          {!loading && !error && filteredUsers.length > 0 && (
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
                    {(canManageUsers || canManageBranchUsers) && <th className="border p-2">إجراءات الإدارة</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user, index) => (
                    <tr key={user.id} className="border-b">
                      <td className="border p-2 text-center">{index + 1}</td>
                      <td className="border p-2 font-semibold">{user.username}</td>
                      <td className="border p-2">{user.name}</td>
                      <td className="border p-2">
                        {canManageUsers ? (
                          <select
                            aria-label={`دور ${user.username}`}
                            value={drafts[user.id]?.role ?? user.role}
                            onChange={event => setDrafts(current => ({ ...current, [user.id]: { role: event.target.value, branch: current[user.id]?.branch ?? user.branch } }))}
                            className="rounded border bg-white px-2 py-1"
                            disabled={savingId === user.id}
                          >
                            <option value="مدخل بيانات">مدخل بيانات</option>
                            <option value="مسؤول شكاوى وامتثال">مسؤول شكاوى وامتثال</option>
                            <option value="إدارة عامة">إدارة عامة</option>
                            <option value="مدير النظام">مدير النظام</option>
                          </select>
                        ) : user.role}
                      </td>
                      <td className="border p-2 font-semibold text-blue-700">
                        {canManageUsers ? (
                          <select
                            aria-label={`فرع ${user.username}`}
                            value={drafts[user.id]?.branch ?? user.branch}
                            onChange={event => setDrafts(current => ({ ...current, [user.id]: { role: current[user.id]?.role ?? user.role, branch: event.target.value } }))}
                            className="rounded border bg-white px-2 py-1"
                            disabled={savingId === user.id}
                          >
                            {["الإدارة العامة", "فرع تعز", "فرع عدن", "فرع المكلا", "مكتب مأرب", "فرع صنعاء", "فرع عمران", "فرع حجة", "فرع الحديدة", "فرع إب"].map(branch => <option key={branch} value={branch}>{branch}</option>)}
                          </select>
                        ) : user.branch}
                      </td>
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
                      {(canManageUsers || canManageBranchUsers) && (
                        <td className="border p-2">
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            {canManageUsers && (
                              <button
                                type="button"
                                disabled={savingId === user.id || (drafts[user.id]?.role === user.role && drafts[user.id]?.branch === user.branch)}
                                onClick={() => void updateUser(user.id, { role: drafts[user.id]?.role ?? user.role, branch: drafts[user.id]?.branch ?? user.branch })}
                                className="rounded border border-blue-200 px-2 py-1 font-bold text-blue-700 disabled:opacity-40"
                              >{savingId === user.id ? "جارٍ الحفظ..." : "حفظ الصلاحيات"}</button>
                            )}
                            {(canManageUsers || (canManageBranchUsers && user.role === "مدخل بيانات")) && (
                            <button
                              type="button"
                              disabled={savingId === user.id}
                              onClick={() => {
                                const nextActive = !user.active
                                if (window.confirm(nextActive ? "هل تريد إعادة تفعيل هذا الحساب؟" : "سيتم إيقاف الحساب وإنهاء جلساته الحالية. هل تريد المتابعة؟")) {
                                  void updateUser(user.id, { active: nextActive })
                                }
                              }}
                              className={user.active ? "rounded border border-red-200 px-2 py-1 font-bold text-red-700 disabled:opacity-40" : "rounded border border-emerald-200 px-2 py-1 font-bold text-emerald-700 disabled:opacity-40"}
                            >{user.active ? "إيقاف الحساب" : "إعادة التفعيل"}</button>
                            ) }
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 leading-6 text-amber-800">
            {canManageUsers
              ? "تعديلات الدور والفرع وإيقاف الحساب تُحفظ على الخادم مع سجل تدقيق. لا يمكن إيقاف حسابك الحالي أو خفض صلاحية آخر مدير نظام نشط."
              : canManageBranchUsers
                ? "يمكن لمسؤول الشكاوى إنشاء حسابات مدخلي البيانات في فرعه فقط، وإيقافها أو إعادة تفعيلها. أما تغيير الأدوار والفروع الإدارية فمحصور بمدير النظام."
                : "تظهر إجراءات إدارة الحسابات لمدير النظام أو مسؤول الشكاوى في حدود صلاحيات الفرع."}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
