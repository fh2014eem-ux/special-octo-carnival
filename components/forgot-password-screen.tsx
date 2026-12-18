"use client"

import { useState } from "react"
import Link from "next/link"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import { OFFICIAL_NAME, SYSTEM_NAME } from "@/lib/data/constants"
import { Mail, ArrowRight } from "lucide-react"

export function ForgotPasswordScreen() {
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage("")
    setError("")
    setLoading(true)
    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (result.error) {
        setError("تعذر إرسال رسالة الاستعادة حالياً. تحقق من البريد وحاول لاحقاً.")
      } else {
        setMessage("إذا كان البريد مسجلاً في النظام، فستصلك رسالة تتضمن اسم المستخدم ورابطاً آمناً لإعادة تعيين كلمة المرور.")
      }
    } catch {
      setError("خدمة البريد الإلكتروني غير مهيأة حالياً. يرجى التواصل مع مسؤول النظام.")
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
            <h2 className="mb-2 text-lg font-semibold">استعادة اسم المستخدم أو كلمة المرور</h2>
            <p className="mb-5 text-sm text-muted-foreground">أدخل البريد الإلكتروني المسجل في حسابك. سنرسل إليه اسم المستخدم ورابطاً مؤقتاً لإعادة تعيين كلمة المرور.</p>
            <form onSubmit={submit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="recovery-email">البريد الإلكتروني</Label>
                <Input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" dir="ltr" />
              </div>
              {message && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>}
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full gap-2" disabled={loading}><Mail className="size-4" />{loading ? "جارٍ إرسال الطلب..." : "إرسال رسالة الاستعادة"}</Button>
            </form>
            <Link href="/" className="mt-5 flex items-center justify-center gap-2 text-sm text-primary hover:underline"><ArrowRight className="size-4" />العودة إلى تسجيل الدخول</Link>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
