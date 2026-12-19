import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { toNextJsHandler } from "better-auth/next-js"

const handlers = toNextJsHandler(auth)

export const GET = handlers.GET

// Self-registration must remain closed. Authorized administrators create
// accounts through the authenticated /api/users endpoint instead.
export async function POST(request: Request) {
  const pathname = new URL(request.url).pathname
  if (pathname.endsWith("/sign-up/email")) {
    return NextResponse.json(
      { error: "التسجيل الذاتي غير متاح. اطلب إنشاء الحساب من مسؤول النظام أو مسؤول الشكاوى." },
      { status: 403 },
    )
  }
  return handlers.POST(request)
}
