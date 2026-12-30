import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

function value(input: unknown, max = 5000) {
  return typeof input === "string" ? input.trim().slice(0, max) : ""
}

const ALLOWED_ATTACHMENT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])
const MAX_ATTACHMENT_SIZE = 8 * 1024 * 1024
const MAX_TOTAL_ATTACHMENT_SIZE = 20 * 1024 * 1024
const MAX_ATTACHMENTS = 5

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  try {
    const records = await prisma.fieldMonitoringVisit.findMany({
      where: isSystemAdministrator(user) ? {} : { branch: { in: branchNames(user.branch || "") } },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true, projectNumber: true, projectName: true, projectNumbers: true, projectNames: true,
        visitStartDate: true, visitEndDate: true, location: true, governorate: true,
        directorate: true, subDistrict: true, village: true, team: true, goal: true, result: true, createdAt: true,
        attachments: { select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true } },
      },
    })
    return NextResponse.json({ items: records })
  } catch (error) {
    console.error("Field monitoring listing failed", error)
    return NextResponse.json({ error: "تعذر جلب تقارير المتابعة الميدانية." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  const allowedRoles = [DATA_ENTRY_ROLE, COMPLAINTS_MANAGER_ROLE, SYSTEM_ADMIN_ROLE]
  if (!user.role || !allowedRoles.includes(user.role as (typeof allowedRoles)[number])) {
    return NextResponse.json({ error: "لا تملك صلاحية تسجيل تقارير المتابعة." }, { status: 403 })
  }

  const branch = user.branch || (isSystemAdministrator(user) ? "الإدارة العامة" : "")
  if (!branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  let payload: Record<string, unknown>
  let attachments: File[] = []
  try {
    if ((request.headers.get("content-type") || "").includes("multipart/form-data")) {
      const form = await request.formData()
      const rawPayload = form.get("payload")
      if (typeof rawPayload !== "string") throw new Error("missing payload")
      const parsed: unknown = JSON.parse(rawPayload)
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid payload")
      payload = parsed as Record<string, unknown>
      attachments = form.getAll("attachments").filter((item): item is File => item instanceof File && item.size > 0)
    } else {
      const parsed: unknown = await request.json()
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
      payload = parsed as Record<string, unknown>
    }
  } catch {
    return NextResponse.json({ error: "بيانات التقرير أو المرفقات غير صحيحة." }, { status: 400 })
  }

  const totalAttachmentSize = attachments.reduce((sum, file) => sum + file.size, 0)
  if (attachments.length > MAX_ATTACHMENTS ||
      attachments.some(file => file.size > MAX_ATTACHMENT_SIZE || !ALLOWED_ATTACHMENT_TYPES.has(file.type)) ||
      totalAttachmentSize > MAX_TOTAL_ATTACHMENT_SIZE) {
    return NextResponse.json({ error: "يسمح بخمسة مرفقات كحد أقصى من PDF أو JPG أو PNG، بحد 8 ميجابايت للملف و20 ميجابايت إجمالاً." }, { status: 422 })
  }

  const attachmentContents = new Map<File, Uint8Array<ArrayBuffer>>()
  for (const file of attachments) {
    const bytes = Buffer.from(await file.arrayBuffer())
    const isPdf = file.type === "application/pdf" && bytes.subarray(0, 5).toString("ascii") === "%PDF-"
    const isJpeg = file.type === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    const isPng = file.type === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    if (!isPdf && !isJpeg && !isPng) {
      return NextResponse.json({ error: "نوع ملف غير مدعوم أو لا يطابق محتوى الملف. المسموح: PDF وJPG وPNG." }, { status: 415 })
    }
    const fileContent = new Uint8Array(bytes.length)
    fileContent.set(bytes)
    attachmentContents.set(file, fileContent)
  }

  const rawProjectNumbers = Array.isArray(payload.projectNumbers) ? payload.projectNumbers : [payload.projectNumber]
  const projectNumbers = Array.from(new Set(rawProjectNumbers.map(item => value(item, 100)).filter(Boolean)))
  const projectNumber = projectNumbers[0] || value(payload.projectNumber, 100)
  const result = value(payload.result, 10000)
  const team = value(payload.team, 500)
  const startValue = value(payload.visitStartDate ?? payload.visitDate, 30)
  const endValue = value(payload.visitEndDate ?? payload.visitDate, 30)
  const goal = value(payload.goal, 2000)
  if (!projectNumber || projectNumbers.length < 1 || projectNumbers.length > 25 || result.length < 5 || !team || !startValue || !endValue || !goal) {
    return NextResponse.json({ error: "اختر مشروعاً واحداً على الأقل (وبحد أقصى 25 مشروعاً)، وأدخل فترة الزيارة وهدفها واسم الفريق والنتائج." }, { status: 422 })
  }
  const visitStartDate = new Date(startValue)
  const visitEndDate = new Date(endValue)
  if (Number.isNaN(visitStartDate.getTime()) || Number.isNaN(visitEndDate.getTime())) {
    return NextResponse.json({ error: "فترة الزيارة غير صحيحة." }, { status: 422 })
  }
  if (visitEndDate < visitStartDate) {
    return NextResponse.json({ error: "تاريخ نهاية الزيارة يجب ألا يسبق تاريخ بدايتها." }, { status: 422 })
  }

  const projects = await prisma.chmReferenceProject.findMany({
    where: { projectNumber: { in: projectNumbers }, active: true },
    select: { projectNumber: true, projectName: true, branch: true, active: true },
  })
  if (projects.length !== projectNumbers.length) {
    return NextResponse.json({ error: "يوجد مشروع واحد أو أكثر غير موجود أو غير نشط في السجل المركزي." }, { status: 422 })
  }
  if (!isSystemAdministrator(user) && projects.some(project => project.branch && !branchNames(branch).includes(project.branch))) {
    return NextResponse.json({ error: "يوجد مشروع لا يتبع نطاق فرعك." }, { status: 403 })
  }
  const projectsByNumber = new Map(projects.map(project => [project.projectNumber, project]))
  const orderedProjects = projectNumbers.map(number => projectsByNumber.get(number)!).filter(Boolean)
  if (orderedProjects.length !== projectNumbers.length) {
    return NextResponse.json({ error: "تعذر مطابقة المشاريع المحددة مع السجل المرجعي." }, { status: 422 })
  }

  const governorate = value(payload.governorate, 120)
  const directorate = value(payload.directorate, 120)
  const subDistrict = value(payload.subDistrict, 120)
  const village = value(payload.village, 160)
  if ((directorate && !governorate) || (subDistrict && !directorate) || (village && !subDistrict)) {
    return NextResponse.json({ error: "يجب اختيار الموقع بالتسلسل: المحافظة ثم المديرية ثم العزلة ثم القرية/الحي." }, { status: 422 })
  }
  if (governorate) {
    const configuredBranch = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
    if (!isSystemAdministrator(user) && !configuredBranch?.provinces.includes(governorate)) {
      return NextResponse.json({ error: "المحافظة لا تتبع نطاق فرعك." }, { status: 403 })
    }
    const locationExists = await prisma.chmReferenceLocation.findFirst({
      where: {
        active: true, governorate,
        ...(directorate ? { directorate } : {}),
        ...(subDistrict ? { subDistrict } : {}),
        ...(village ? { village } : {}),
      },
      select: { locationKey: true },
    })
    if (!locationExists) return NextResponse.json({ error: "الموقع المحدد غير موجود في قاعدة البيانات المرجعية." }, { status: 422 })
  }
  const location = [governorate, directorate, subDistrict, village].filter(Boolean).join(" / ") || value(payload.location, 500) || null
  const projectNames = orderedProjects.map(project => project.projectName)

  try {
    const record = await prisma.$transaction(async tx => {
      const created = await tx.fieldMonitoringVisit.create({
        data: {
          projectNumber: orderedProjects[0].projectNumber,
          projectName: orderedProjects[0].projectName,
          projectNumbers,
          projectNames,
          visitStartDate,
          visitEndDate,
          location,
          governorate: governorate || null,
          directorate: directorate || null,
          subDistrict: subDistrict || null,
          village: village || null,
          team,
          goal,
          result,
          branch,
          createdById: user.id,
          createdByName: user.name,
        },
        select: {
          id: true, projectNumber: true, projectName: true, projectNumbers: true, projectNames: true,
          visitStartDate: true, visitEndDate: true, location: true, governorate: true,
          directorate: true, subDistrict: true, village: true, team: true, goal: true, result: true, createdAt: true,
        },
      })
      const savedAttachments = []
      for (const file of attachments) {
        savedAttachments.push(await tx.fieldMonitoringAttachment.create({
          data: {
            visitId: created.id,
            fileName: file.name.slice(0, 255),
            mimeType: file.type,
            fileSize: file.size,
            fileContent: attachmentContents.get(file)!,
          },
          select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true },
        }))
      }
      await tx.auditLog.create({
        data: {
          operationId: created.id,
          action: "FIELD_MONITORING_VISIT_CREATED",
          performedBy: user.id,
          details: JSON.stringify({
            projectNumbers: created.projectNumbers,
            visitStartDate: visitStartDate.toISOString(),
            visitEndDate: visitEndDate.toISOString(),
            attachmentCount: savedAttachments.length,
          }),
        },
      })
      return { ...created, attachments: savedAttachments }
    })
    return NextResponse.json({ message: "تم حفظ تقرير المتابعة ومرفقاته مركزياً.", item: record }, { status: 201 })
  } catch (error) {
    console.error("Field monitoring create failed", error)
    return NextResponse.json({ error: "تعذر حفظ تقرير المتابعة في قاعدة البيانات." }, { status: 500 })
  }
}
