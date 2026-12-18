"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import { OFFICIAL_NAME, SYSTEM_NAME } from "@/lib/data/constants"
import { KeyRound, ArrowRight } from "lucide-react"

export function ResetPasswordScreen() {
  const [token, setToken] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setToken(params.get("token") ?? "")
    if (params.get("error")) setError("رابط الاستعادة غير صالح أو انتهت صلاحيته. اطلب رسالة جديدة.")
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage("")
    setError("")
    if (!token) { setError("رابط الاستعادة غير مكتمل. اطلب رسالة جديدة."); return }
    if (password.length < 8) { setError("يجب ألا تقل كلمة المرور عن 8 خانات."); return }
    if (password !== confirm) { setError("كلمتا المرور غير متطابقتين."); return }
    setLoading(true)
    try {
      const result = await authClient.resetPassword({ newPassword: password, token })
      if (result.error) setError("تعذر تغيير كلمة المرور. قد يكون الرابط مستخدماً أو منتهي الصلاحية.")
      else setMessage("تم تغيير كلمة المرور بنجاح. يمكنك الآن العودة وتسجيل الدخول.")
    } catch {
      setError("تعذر الاتصال بخدمة المصادقة. لم يتم تأكيد تغيير كلمة المرور.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-secondary to-background p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold">{SYSTEM_NAME}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{OFFICIAL_NAME}</p>
        </div>
        <Card className="shadow-xl">
          <CardContent className="pt-6">
            <h2 className="mb-2 text-lg font-semibold">تعيين كلمة مرور جديدة</h2>
            <p className="mb-5 text-sm text-muted-foreground">اختر كلمة مرور جديدة لا تقل عن 8 خانات. سيؤدي نجاح العملية إلى إنهاء الجلسات السابقة.</p>
            <form onSubmit={submit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2"><Label htmlFor="new-password">كلمة المرور الجديدة</Label><Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={event => setPassword(event.target.value)} /></div>
              <div className="flex flex-col gap-2"><Label htmlFor="confirm-password">تأكيد كلمة المرور</Label><Input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={event => setConfirm(event.target.value)} /></div>
              {message && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>}
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full gap-2" disabled={loading || !token || !!message}><KeyRound className="size-4" />{loading ? "جارٍ تحديث كلمة المرور..." : "حفظ كلمة المرور الجديدة"}</Button>
            </form>
            <Link href="/" className="mt-5 flex items-center justify-center gap-2 text-sm text-primary hover:underline"><ArrowRight className="size-4" />العودة إلى تسجيل الدخول</Link>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
