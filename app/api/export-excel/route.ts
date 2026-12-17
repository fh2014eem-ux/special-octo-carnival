import { NextRequest, NextResponse } from "next/server"
import * as XLSX from "xlsx"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user)) {
    return NextResponse.json({ error: "تصدير البيانات متاح لمدير النظام فقط حتى اكتمال التصدير المقيد بنطاق الفرع." }, { status: 403 })
  }

  const url = new URL(req.url)
  const type = url.searchParams.get("type") || "operations"

  let dataToExport: any[] = []

  if (type === "operations") {
    dataToExport = [
      {
        "رقم العملية": "OP-800-1001",
        "تاريخ القيد": "2025-01-15",
        "نوع العملية": "شكوى",
        "اسم الشاكي": "مواطن مستفيد",
        "الجنس": "ذكر",
        "رقم الهاتف": "770000000",
        "المحافظة": "تعز",
        "المديرية": "المظفر",
        "العزلة": "عزلة المظفر",
        "القرية": "حي عمد",
        "رقم المشروع": "800-13361",
        "اسم المشروع": "مدرسة الشهيد العلفي",
        "القطاع الرئيسي": "التعليم",
        "الممول": "البنك الدولي",
        "قناة الاستقبال": "مركز الاتصال",
        "حالة العملية": "مغلقة",
        "التصنيف الرئيسي": "عدالة التدخلات",
        "التصنيف الفرعي": "سقوط اسم من الكشوفات",
        "التصنيف النهائي": "محقة",
        "الإجراء المتخذ": "تم إضافة الاسم وإعادة الصرف",
        "جهة المعالجة": "ضابط الشكاوى بالفرع",
        "تاريخ الإحالة": "2025-01-16",
        "تاريخ الإغلاق": "2025-01-20",
        "المدة الزمنية للحل": "5 أيام",
        "ملاحظات المراجعة": "بيانات نموذجية توضيحية وليست سجلات تشغيلية"
      }
    ]
  } else if (type === "awareness") {
    dataToExport = [
      {
        "رقم المشروع": "800-13438",
        "اسم المشروع": "بيانات توضيحية",
        "القطاع": "الزراعة",
        "الممول": "بيانات نموذجية",
        "نوع التوعية": "أساسية",
        "منفذ التوعية": "فريق التوعية بالفرع",
        "تاريخ التوعية": "2025-02-11",
        "مكان التوعية": "موقع المشروع",
        "عدد الذكور": 35,
        "عدد الإناث": 20,
        "إجمالي المستفيدين": 55,
        "عدد البروشورات": 57,
        "عدد الملصقات": 243,
        "وجود لجنة مجتمعية": "نعم",
        "تم تدريب اللجنة": "نعم",
        "حاضرون اللجنة (ذكور)": 7,
        "حاضرون اللجنة (إناث)": 3,
        "إجمالي اللجنة المتربين": 10
      }
    ]
  } else if (type === "boxes") {
    dataToExport = [
      {
        "رقم المشروع": "800-13076",
        "اسم المشروع": "بيانات توضيحية",
        "تاريخ تعليق الصندوق": "2024-10-30",
        "عدد الصناديق": 1,
        "مكان التعليق": "المدخل الرئيسي للمشروع",
        "عدد مرات الفتح": 2,
        "عدد دفاتر المحاضر": 1,
        "إجمالي الوثائق بالصندوق": 8,
        "عدد الشكاوى المقبولة": 8,
        "عدد المرفوضة": 0,
        "عدد الشكاوى": 3,
        "عدد البلاغات": 1,
        "عدد الاستعلامات": 0,
        "عدد الطلبات": 4,
        "تاريخ آخر محضر فتح": "2025-01-10"
      }
    ]
  } else {
    return NextResponse.json({ error: "نوع التصدير غير مدعوم." }, { status: 400 })
  }

  const worksheet = XLSX.utils.json_to_sheet(dataToExport)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, "بيانات توضيحية")

  const excelBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" })

  return new NextResponse(excelBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename=sample-report-${type}.xlsx`,
      "Cache-Control": "no-store",
    },
  })
}
