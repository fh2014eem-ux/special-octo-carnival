import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser()
  if (!user) {
    return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  }
  if (!isSystemAdministrator(user)) {
    return NextResponse.json(
      { error: "تصدير التقارير متاح لمدير النظام فقط حتى اكتمال التصدير المقيد بنطاق الفرع." },
      { status: 403 },
    )
  }

  const format = new URL(req.url).searchParams.get("format") || "word"
  if (format !== "word" && format !== "text" && format !== "pdf") {
    return NextResponse.json({ error: "صيغة التقرير غير مدعومة." }, { status: 400 })
  }

  const [
    operationsCount,
    statusGroups,
    awarenessCount,
    boxesCount,
    openingMinutesCount,
    monitoringVisitsCount,
    inventoryItemsCount,
  ] = await Promise.all([
    prisma.complaintOperation.count(),
    prisma.complaintOperation.groupBy({
      by: ["status"],
      _count: { _all: true },
      orderBy: { status: "asc" },
    }),
    prisma.fieldAwareness.count(),
    prisma.fieldBox.count(),
    prisma.boxOpeningMinute.count(),
    prisma.fieldMonitoringVisit.count(),
    prisma.inventoryItem.count(),
  ])

  const generatedAt = new Date().toLocaleString("ar-YE", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Aden",
  })
  const statusLines = statusGroups.map(
    (group) => `- ${group.status}: ${group._count._all}`,
  )
  const reportLines = [
    "تقرير إحصائي لنظام الشكاوى والبلاغات CHM-SFD",
    `تاريخ ووقت إنشاء التقرير: ${generatedAt}`,
    "",
    "أولاً: العمليات والشكاوى",
    `إجمالي العمليات المسجلة: ${operationsCount}`,
    ...(statusLines.length ? statusLines : ["لا توجد عمليات مسجلة."]),
    "",
    "ثانياً: الوحدات التشغيلية",
    `أنشطة التوعية الميدانية: ${awarenessCount}`,
    `صناديق الشكاوى: ${boxesCount}`,
    `محاضر فتح الصناديق: ${openingMinutesCount}`,
    `زيارات المتابعة الميدانية: ${monitoringVisitsCount}`,
    `أصناف/حركات المخزون المسجلة: ${inventoryItemsCount}`,
    "",
    "مصدر البيانات: قاعدة PostgreSQL المرتبطة بالنظام عبر Prisma.",
    "هذا التقرير يعرض أعداد السجلات الحالية ولا يستبدل التقارير التفصيلية المعتمدة.",
  ]
  const fullReportText = reportLines.join("\n")

  if (format === "text") {
    return new NextResponse(fullReportText, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": "attachment; filename=chm-sfd-summary.txt",
        "Cache-Control": "no-store",
      },
    })
  }

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><title>تقرير CHM-SFD</title>
<style>body{font-family:Arial,sans-serif;direction:rtl;text-align:right;line-height:1.8}h1{font-size:20pt}pre{white-space:pre-wrap;font-family:Arial,sans-serif}</style>
</head>
<body><h1>تقرير إحصائي لنظام الشكاوى والبلاغات CHM-SFD</h1><pre>${escapeHtml(fullReportText)}</pre></body>
</html>`

  if (format === "pdf") {
    const printableHtml = html.replace(
      "</head>",
      "<style>@page{size:A4;margin:18mm}body{max-width:190mm;margin:auto}pre{font-size:11pt}</style></head>",
    )
    return new NextResponse(printableHtml, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": "inline; filename=chm-sfd-summary-preview.html",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  }

  return new NextResponse(html, {
    headers: {
      "Content-Type": "application/msword; charset=utf-8",
      "Content-Disposition": "attachment; filename=chm-sfd-summary.doc",
      "Cache-Control": "no-store",
    },
  })
}
