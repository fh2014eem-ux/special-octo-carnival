import { NextResponse } from "next/server"
import * as XLSX from "xlsx"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const LIMIT = 10000

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}
function teamNames(value: unknown) {
  if (!Array.isArray(value)) return ""
  return value.map(item => {
    if (!item || typeof item !== "object") return ""
    const row = item as Record<string, unknown>
    return [row.roleName, row.fullName].filter(Boolean).join(": ")
  }).filter(Boolean).join("؛ ")
}
function dateOnly(value: Date | string | null | undefined) {
  if (!value) return ""
  return value instanceof Date ? value.toISOString().slice(0, 10) : value
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (![COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(user.role as never)) {
    return NextResponse.json({ error: "تصدير سجلات الصناديق والمحاضر متاح لمسؤولي المراجعة فقط." }, { status: 403 })
  }
  if (!isSystemAdministrator(user) && user.role !== GENERAL_ADMIN_ROLE && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const params = new URL(request.url).searchParams
  const kind = params.get("kind") || "boxes"
  if (kind !== "boxes" && kind !== "minutes") return NextResponse.json({ error: "نوع التصدير غير صحيح." }, { status: 422 })
  const projectNumber = (params.get("projectNumber") || "").trim()
  const funder = (params.get("funder") || "").trim()
  const governorate = (params.get("governorate") || "").trim()
  const status = (params.get("status") || "").trim()
  const delayStatusValue = (params.get("delayStatus") || "").trim()
  const boxNumber = (params.get("boxNumber") || "").trim()
  const requestedBranch = (params.get("branch") || "").trim()
  const from = (params.get("from") || "").trim()
  const to = (params.get("to") || "").trim()
  const hasOperations = params.get("hasOperations") || "all"
  const branchScope = isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE
    ? (requestedBranch ? { branch: { in: branchNames(requestedBranch) } } : {})
    : { branch: { in: branchNames(user.branch || "") } }

  let rows: Array<Record<string, string | number | boolean>> = []
  let sheetName = "صناديق الشكاوى الميدانية"
  if (kind === "boxes") {
    const records = await prisma.fieldBox.findMany({
      where: {
        ...branchScope,
        ...(projectNumber ? { OR: [{ projectNumber: { contains: projectNumber, mode: "insensitive" as const } }, { projectName: { contains: projectNumber, mode: "insensitive" as const } }] } : {}),
        ...(funder ? { funder: { contains: funder, mode: "insensitive" } } : {}),
        ...(governorate ? { governorate: { contains: governorate, mode: "insensitive" } } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: "desc" }, take: LIMIT,
      select: {
        boxNumber: true, projectNumber: true, projectName: true, funder: true, governorate: true,
        installLocation: true, installDate: true, reasonForPlace: true, chosenBy: true, boxCount: true,
        status: true, notInstalledReason: true, branch: true, projectTeamSnapshot: true, createdAt: true,
      },
    })
    rows = records.map(record => ({
      "رقم الصندوق": record.boxNumber, "رقم المشروع": record.projectNumber, "اسم المشروع": record.projectName,
      "الممول": record.funder || "", "المحافظة": record.governorate || "", "مكان التعليق": record.installLocation,
      "تاريخ التعليق": record.installDate, "سبب اختيار المكان": record.reasonForPlace, "من اختار المكان": record.chosenBy,
      "عدد الصناديق": record.boxCount, "حالة الصندوق": record.status, "سبب عدم التركيب": record.notInstalledReason || "", "الفرع": record.branch,
      "فريق المشروع": teamNames(record.projectTeamSnapshot), "تاريخ التسجيل": dateOnly(record.createdAt),
    }))
  } else {
    sheetName = "محاضر فتح صناديق الشكاوى"
    const records = await prisma.boxOpeningMinute.findMany({
      where: {
        ...branchScope,
        ...(projectNumber ? { OR: [{ projectNumber: { contains: projectNumber, mode: "insensitive" as const } }, { projectName: { contains: projectNumber, mode: "insensitive" as const } }] } : {}),
        ...(funder || governorate ? { box: { is: {
          ...(funder ? { funder: { contains: funder, mode: "insensitive" as const } } : {}),
          ...(governorate ? { governorate: { contains: governorate, mode: "insensitive" as const } } : {}),
        } } } : {}),
        ...(boxNumber ? { boxNumber: { contains: boxNumber, mode: "insensitive" as const } } : {}),
        ...(delayStatusValue ? { delayStatus: delayStatusValue } : {}),
        ...(from || to ? { openingDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
        ...(hasOperations === "yes" ? { totalOperations: { gt: 0 } } : hasOperations === "no" ? { totalOperations: 0 } : {}),
      },
      orderBy: { createdAt: "desc" }, take: LIMIT,
      select: {
        minuteNumber: true, boxNumber: true, projectNumber: true, projectName: true, openingDate: true,
        expectedDate: true, minutesDate: true, deliveryDate: true, entryDate: true, openingCommittee: true,
        totalOperations: true, complaintsCount: true, reportsCount: true, requestsCount: true,
        proposalsCount: true, inquiriesCount: true, praisesCount: true, rejectedAttachments: true,
        rejectionReasons: true, delayStatus: true, branch: true, projectTeamSnapshot: true, createdAt: true,
      },
    })
    rows = records.map(record => ({
      "رقم المحضر": record.minuteNumber, "رقم الصندوق": record.boxNumber, "رقم المشروع": record.projectNumber,
      "اسم المشروع": record.projectName, "تاريخ الفتح المتوقع": record.expectedDate, "تاريخ الفتح": record.openingDate,
      "تاريخ المحضر": record.minutesDate, "تاريخ التسليم": record.deliveryDate, "تاريخ الإدخال": record.entryDate,
      "لجنة الفتح": record.openingCommittee, "إجمالي الوثائق المقبولة": record.totalOperations,
      "الوثائق المرفوضة": record.rejectedAttachments, "الشكاوى": record.complaintsCount,
      "البلاغات": record.reportsCount, "الطلبات": record.requestsCount, "المقترحات": record.proposalsCount,
      "الاستعلامات": record.inquiriesCount, "الإطراءات": record.praisesCount, "سبب الرفض": record.rejectionReasons || "",
      "حالة التأخير": record.delayStatus, "الفرع": record.branch, "فريق المشروع": teamNames(record.projectTeamSnapshot),
      "تاريخ التسجيل": dateOnly(record.createdAt),
    }))
  }

  if (!rows.length) return NextResponse.json({ error: "لا توجد سجلات مطابقة للفلاتر المحددة." }, { status: 404 })
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), sheetName)
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" })
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename=chm-sfd-${kind}-filtered.xlsx`,
      "Cache-Control": "private, no-store",
      "X-Export-Count": String(rows.length),
      "X-Export-Limit": String(LIMIT),
    },
  })
}
