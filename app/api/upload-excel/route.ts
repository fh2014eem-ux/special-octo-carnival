import { NextRequest, NextResponse } from "next/server"
import * as XLSX from "xlsx"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const ALLOWED_EXTENSIONS = new Set(["xlsx", "csv"])

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ success: false, message: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user)) {
    return NextResponse.json({ success: false, message: "فحص ملفات البيانات المرجعية متاح لمدير النظام فقط." }, { status: 403 })
  }

  try {
    const formData = await req.formData()
    const file = formData.get("file")
    const fileType = formData.get("type")

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, message: "لم يتم إرفاق ملف صالح." }, { status: 400 })
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ success: false, message: "حجم الملف يجب أن يكون أكبر من صفر ولا يتجاوز 10 ميجابايت." }, { status: 413 })
    }

    const extension = file.name.split(".").pop()?.toLowerCase() ?? ""
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      return NextResponse.json({ success: false, message: "الملفات المدعومة هي Excel بصيغة XLSX أو CSV فقط." }, { status: 415 })
    }

    const bytes = await file.arrayBuffer()
    const workbook = XLSX.read(Buffer.from(bytes), { type: "buffer", cellDates: true })
    const firstSheetName = workbook.SheetNames[0]
    if (!firstSheetName) {
      return NextResponse.json({ success: false, message: "الملف لا يحتوي على ورقة بيانات." }, { status: 422 })
    }
    const worksheet = workbook.Sheets[firstSheetName]
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: null })

    return NextResponse.json({
      success: true,
      count: jsonData.length,
      type: typeof fileType === "string" ? fileType : "",
      sheet: firstSheetName,
      data: jsonData,
      imported: false,
      message: "تم فحص الملف فقط. لم تُحفظ أي بيانات في قاعدة التشغيل.",
    }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ success: false, message: "تعذر قراءة الملف. تحقق من سلامة ملف Excel أو CSV." }, { status: 400 })
  }
}
