import { NextRequest, NextResponse } from "next/server"
import * as XLSX from "xlsx"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const EXPORT_LIMIT = 10_000

function dateOnly(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : ""
}

function additionalDetails(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser()
  if (!user) {
    return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  }
  if (!isSystemAdministrator(user)) {
    return NextResponse.json(
      { error: "تصدير البيانات متاح لمدير النظام فقط حتى اكتمال التصدير المقيد بنطاق الفرع." },
      { status: 403 },
    )
  }

  const url = new URL(req.url)
  const type = url.searchParams.get("type") || "operations"
  let dataToExport: Array<Record<string, string | number>> = []
  let sheetName = "العمليات"

  if (type === "operations") {
    const records = await prisma.complaintOperation.findMany({
      orderBy: { createdAt: "desc" },
      take: EXPORT_LIMIT,
      select: {
        operationNumber: true,
        createdAt: true,
        type: true,
        applicantName: true,
        applicantRole: true,
        defendant: true,
        secondaryPhone: true,
        citizenEmail: true,
        description: true,
        priority: true,
        sensitivity: true,
        internalNotes: true,
        responseMessage: true,
        responseChannels: true,
        finalEvaluation: true,
        needsAnalysis: true,
        dueDate: true,
        additionalData: true,
        gender: true,
        phone: true,
        governorate: true,
        directorate: true,
        subDistrict: true,
        villageOrNeighborhood: true,
        projectNumber: true,
        projectName: true,
        channel: true,
        status: true,
        primaryCategory: true,
        subCategory: true,
        secondSubCategory: true,
        assignedTo: true,
        finalResponse: true,
        closedAt: true,
        branch: true,
      },
    })
    dataToExport = records.map((record) => {
      const details = additionalDetails(record.additionalData)
      return {
      "رقم العملية": record.operationNumber,
      "تاريخ القيد": dateOnly(record.createdAt),
      "نوع العملية": record.type,
      "طبيعة العملية": String(details.operationNature || "جديدة"),
      "رقم العملية الرئيس": String(details.parentOperationNumber || ""),
      "نوع الإدخال": String(details.intakeMode || "فردي"),
      "اسم مقدم العملية": record.applicantName,
      "صفة مقدم العملية": record.applicantRole ?? "",
      "الجنس": record.gender,
      "رقم الهاتف": record.phone,
      "هاتف إضافي": record.secondaryPhone ?? "",
      "البريد الإلكتروني": record.citizenEmail ?? "",
      "الطرف المشكو به": record.defendant ?? "",
      "المحافظة": record.governorate ?? "",
      "المديرية": record.directorate ?? "",
      "العزلة": record.subDistrict ?? "",
      "القرية أو الحي": record.villageOrNeighborhood ?? "",
      "رقم المشروع": record.projectNumber ?? "",
      "اسم المشروع": record.projectName ?? "",
      "قناة الاستقبال": record.channel,
      "حالة العملية": record.status,
      "حالة مراجعة الفرع": String(details.workflowStatus || "معتمدة"),
      "الأولوية": record.priority,
      "الحساسية": record.sensitivity ?? "",
      "ملخص العملية": record.description,
      "بيانات إضافية": String(details.additionalData || ""),
      "التصنيف الرئيسي": record.primaryCategory ?? "",
      "التصنيف الفرعي": record.subCategory ?? "",
      "التصنيف الفرعي الثاني": record.secondSubCategory ?? "",
      "جهة المعالجة": record.assignedTo ?? "",
      "ملاحظات المعالجة الداخلية": record.internalNotes ?? "",
      "الرد النهائي": record.finalResponse ?? "",
      "نص رسالة الرد": record.responseMessage ?? "",
      "قناة إرسال الرد": record.responseChannels ?? "",
      "التقييم النهائي": record.finalEvaluation ?? "",
      "يتطلب التحليل": record.needsAnalysis ?? "",
      "تاريخ الاستحقاق": dateOnly(record.dueDate),
      "تاريخ الإغلاق": dateOnly(record.closedAt),
      "الفرع": record.branch,
      }
    })
  } else if (type === "awareness") {
    sheetName = "التوعية الميدانية"
    const records = await prisma.fieldAwareness.findMany({
      orderBy: { createdAt: "desc" },
      take: EXPORT_LIMIT,
      select: {
        projectNumber: true,
        projectName: true,
        sector: true,
        governorate: true,
        directorate: true,
        awarenessType: true,
        projectCategory: true,
        activityDate: true,
        location: true,
        targetAudience: true,
        totalBeneficiaries: true,
        menCount: true,
        womenCount: true,
        directBeneficiaries: true,
        indirectBeneficiaries: true,
        description: true,
        status: true,
        branch: true,
        createdAt: true,
      },
    })
    dataToExport = records.map((record) => ({
      "رقم المشروع": record.projectNumber,
      "اسم المشروع": record.projectName,
      "القطاع": record.sector,
      "المحافظة": record.governorate,
      "المديرية": record.directorate,
      "نوع التوعية": record.awarenessType,
      "تصنيف المشروع": record.projectCategory,
      "تاريخ النشاط": record.activityDate,
      "مكان النشاط": record.location,
      "الفئة المستهدفة": record.targetAudience,
      "إجمالي المستفيدين": record.totalBeneficiaries,
      "عدد الذكور": record.menCount,
      "عدد الإناث": record.womenCount,
      "المستفيدون المباشرون": record.directBeneficiaries,
      "المستفيدون غير المباشرين": record.indirectBeneficiaries,
      "وصف النشاط": record.description,
      "الحالة": record.status,
      "الفرع": record.branch,
      "تاريخ التسجيل": dateOnly(record.createdAt),
    }))
  } else if (type === "boxes") {
    sheetName = "صناديق الشكاوى"
    const records = await prisma.fieldBox.findMany({
      orderBy: { createdAt: "desc" },
      take: EXPORT_LIMIT,
      select: {
        boxNumber: true,
        projectNumber: true,
        projectName: true,
        installLocation: true,
        installDate: true,
        reasonForPlace: true,
        chosenBy: true,
        branch: true,
        boxCount: true,
        status: true,
        openingResponsibleName: true,
        deliveryResponsibleName: true,
        projectSector: true,
        projectUnit: true,
        funder: true,
        notInstalledReason: true,
        createdAt: true,
      },
    })
    dataToExport = records.map((record) => ({
      "رقم الصندوق": record.boxNumber.startsWith("AWR-") || record.boxNumber.startsWith("SYS-MAN-") || /^BOX-.+-.+$/.test(record.boxNumber) ? "غير مرقم" : record.boxNumber,
      "رقم المشروع": record.projectNumber,
      "اسم المشروع": record.projectName,
      "مكان التعليق": record.installLocation,
      "تاريخ التعليق": record.installDate,
      "مبرر اختيار المكان": record.reasonForPlace,
      "اختيار المكان بواسطة": record.chosenBy,
      "عدد الصناديق": record.boxCount,
      "الحالة": record.status,
      "مسؤول فتح الصندوق": record.openingResponsibleName ?? "",
      "مسؤول الاستلام": record.deliveryResponsibleName ?? "",
      "القطاع": record.projectSector ?? "",
      "الوحدة": record.projectUnit ?? "",
      "الممول": record.funder ?? "",
      "سبب عدم التركيب": record.notInstalledReason ?? "",
      "الفرع": record.branch,
      "تاريخ التسجيل": dateOnly(record.createdAt),
    }))
  } else {
    return NextResponse.json({ error: "نوع التصدير غير مدعوم." }, { status: 400 })
  }

  if (dataToExport.length === 0) {
    return NextResponse.json(
      { error: "لا توجد سجلات محفوظة في قاعدة البيانات لهذا النوع من التصدير." },
      { status: 404 },
    )
  }

  const worksheet = XLSX.utils.json_to_sheet(dataToExport)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  const excelBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" })

  return new NextResponse(excelBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename=chm-sfd-${type}.xlsx`,
      "Cache-Control": "no-store",
      "X-Export-Count": String(dataToExport.length),
      "X-Export-Limit": String(EXPORT_LIMIT),
    },
  })
}
