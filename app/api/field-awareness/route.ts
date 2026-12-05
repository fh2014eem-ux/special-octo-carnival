import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

// Reports and their linked complaint boxes are committed atomically from this endpoint.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function textValue(value: unknown) {
  return typeof value === "string" ? value.trim() : ""
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function isAdminUser(user: { role?: string; branch?: string }) {
  return user.role === "مدير النظام" || user.role === "إدارة عامة" || user.branch === "الإدارة العامة"
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user || session.user.active === false) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول أولاً." }, { status: 401 })
  }
  const isAdmin = isAdminUser(session.user)
  const branch = session.user.branch || ""
  if (!isAdmin && !branch) return NextResponse.json({ error: "حساب المستخدم غير مرتبط بفرع." }, { status: 403 })

  const reports = await prisma.fieldAwareness.findMany({
    where: isAdmin ? {} : { branch },
    orderBy: { createdAt: "desc" },
    take: 500,
  })
  return NextResponse.json({ reports })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user || session.user.active === false) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول أولاً." }, { status: 401 })
  }
  const branch = session.user.branch || ""
  if (!branch) return NextResponse.json({ error: "حساب المستخدم غير مرتبط بفرع." }, { status: 403 })

  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: "بيانات التقرير غير صالحة." }, { status: 400 })
  const projectNumber = textValue(body.projectNumber)
  const projectName = textValue(body.projectName)
  const activityDate = textValue(body.activityDate)
  const requestKey = textValue(body.requestKey)
  if (!projectNumber || !projectName || !activityDate || !requestKey) {
    return NextResponse.json({ error: "يرجى تحديد المشروع والتاريخ ومعرّف حفظ التقرير." }, { status: 422 })
  }

  const referenceBranch = branch === "فرع المكلا" ? "فرع حضرموت" : branch
  const projects = await prisma.$queryRaw<Array<{ projectName: string; branch: string | null; data: unknown }>>`
    SELECT project_name AS "projectName", branch, data
    FROM public.chm_reference_projects
    WHERE active = true AND project_number = ${projectNumber}
    LIMIT 1
  `
  const project = projects[0]
  const isAdmin = isAdminUser(session.user)
  if (!project || project.projectName !== projectName || (!isAdmin && project.branch && project.branch !== referenceBranch)) {
    return NextResponse.json({ error: "المشروع غير موجود في المرجع أو لا يتبع الفرع الحالي." }, { status: 422 })
  }

  const details = body.details && typeof body.details === "object" ? body.details as Record<string, unknown> : body
  const attendees = Array.isArray(details.presentMembers) ? details.presentMembers as Array<Record<string, unknown>> : []
  const menCount = attendees.filter(item => item.gender === "ذكر").length
  const womenCount = attendees.filter(item => item.gender === "أنثى").length
  const directBeneficiaries = Number(body.directBeneficiaries ?? 0)
  const indirectBeneficiaries = Number(body.indirectBeneficiaries ?? 0)
  const rawBoxCount = Number(body.boxCount ?? details.boxCount ?? 0)
  const boxCount = Number.isInteger(rawBoxCount) && rawBoxCount >= 0 ? rawBoxCount : -1
  const hasBox = body.hasBox === true || body.hasBox === "نعم" || details.hasBox === true || details.hasBox === "نعم"
  if (boxCount < 0 || (hasBox && boxCount < 1) || (!hasBox && boxCount !== 0)) {
    return NextResponse.json({ error: "تحقق من إجابة وجود الصندوق وعدد الصناديق." }, { status: 422 })
  }

  const suppliedBoxes = Array.isArray(details.boxes) ? details.boxes.map(objectValue) : []
  const legacySingleBox = boxCount === 1 ? [{
    installLocation: details.boxLocation,
    installDate: details.boxHangDate,
    reasonForPlace: details.boxChoiceReason,
    chosenBy: details.boxChooserName,
  }] : []
  const boxEntries = hasBox ? (suppliedBoxes.length ? suppliedBoxes : legacySingleBox) : []
  if (hasBox && (boxEntries.length !== boxCount || boxEntries.some(item =>
    !textValue(item.installLocation) || !textValue(item.installDate) ||
    !textValue(item.reasonForPlace) || !textValue(item.chosenBy)
  ))) {
    return NextResponse.json({
      error: "يجب إدخال بيانات مستقلة ومكتملة لكل صندوق: مكان التعليق وتاريخه وسبب اختيار المكان والشخص الذي اختاره. لا يمكن إنشاء صناديق من العدد وحده.",
    }, { status: 422 })
  }

  const existing = await prisma.fieldAwareness.findUnique({
    where: { requestKey },
    include: { boxes: { orderBy: { sourceBoxIndex: "asc" } } },
  })
  if (existing) {
    if (existing.branch !== branch || existing.projectNumber !== projectNumber) {
      return NextResponse.json({ error: "معرّف الحفظ مستخدم لتقرير آخر." }, { status: 409 })
    }
    return NextResponse.json({ report: existing, boxes: existing.boxes, duplicate: true }, { status: 200 })
  }

  const projectData = objectValue(project.data)
  try {
    const report = await prisma.$transaction(async tx => {
      const created = await tx.fieldAwareness.create({
        data: {
          projectNumber,
          projectName,
          sector: textValue(body.sector) || textValue(projectData["القطاع الرئيسي"]),
          governorate: textValue(body.governorate),
          directorate: textValue(body.directorate),
          awarenessType: textValue(body.awarenessType) || "توعية أساسية",
          projectCategory: textValue(body.projectCategory) || "مشاريع ميدانية",
          activityDate,
          location: textValue(body.location),
          targetAudience: textValue(body.targetAudience),
          activityGoal: textValue(body.activityGoal),
          topic: textValue(body.topic),
          duration: textValue(body.duration),
          totalBeneficiaries: Math.max(0, directBeneficiaries + indirectBeneficiaries),
          menCount,
          womenCount,
          directBeneficiaries: Math.max(0, directBeneficiaries),
          indirectBeneficiaries: Math.max(0, indirectBeneficiaries),
          description: textValue(body.description),
          attachments: null,
          status: "مرفق",
          details: JSON.parse(JSON.stringify(details)),
          hasBox,
          boxCount,
          requestKey,
          branch,
        },
      })

      if (boxEntries.length) {
        await tx.fieldBox.createMany({
          data: boxEntries.map((entry, index) => ({
            boxNumber: `BOX-${new Date().getFullYear()}-${crypto.randomUUID().replace(/-/g, "").toUpperCase()}`,
            projectNumber,
            projectName,
            installLocation: textValue(entry.installLocation),
            installDate: textValue(entry.installDate),
            reasonForPlace: textValue(entry.reasonForPlace),
            chosenBy: textValue(entry.chosenBy),
            projectSector: textValue(projectData["القطاع الرئيسي"]) || null,
            projectUnit: textValue(projectData["الوحدة"]) || null,
            funder: textValue(projectData["الممول"]) || null,
            branch,
            boxCount: 1,
            status: "يعمل",
            sourceType: "FIELD_AWARENESS",
            sourceAwarenessId: created.id,
            sourceBoxIndex: index + 1,
            sourceBoxKey: `${created.id}:${index + 1}`,
          })),
        })
      }
      return created
    })
    const boxes = await prisma.fieldBox.findMany({
      where: { sourceAwarenessId: report.id },
      orderBy: { sourceBoxIndex: "asc" },
    })
    return NextResponse.json({ report, boxes }, { status: 201 })
  } catch (error) {
    const retry = await prisma.fieldAwareness.findUnique({
      where: { requestKey },
      include: { boxes: { orderBy: { sourceBoxIndex: "asc" } } },
    }).catch(() => null)
    if (retry && retry.branch === branch && retry.projectNumber === projectNumber) {
      return NextResponse.json({ report: retry, boxes: retry.boxes, duplicate: true }, { status: 200 })
    }
    console.error("CHM_FIELD_AWARENESS_CREATE_FAILED", error)
    return NextResponse.json({ error: "تعذر حفظ تقرير التوعية وصناديقه كوحدة واحدة. تحقق من تحديث قاعدة بيانات المعاينة." }, { status: 503 })
  }
}
