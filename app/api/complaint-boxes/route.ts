import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_ATTACHMENT_SIZE = 8 * 1024 * 1024
const MAX_TOTAL_ATTACHMENT_SIZE = 20 * 1024 * 1024
const MAX_ATTACHMENTS = 5
const ALLOWED_ATTACHMENT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}
function text(input: unknown, max = 2000) {
  return typeof input === "string" ? input.trim().slice(0, max) : ""
}
function count(input: unknown) {
  const value = Number(input)
  return Number.isInteger(value) && value >= 0 && value <= 1000000 ? value : -1
}
function projectDataText(data: unknown, keys: string[]) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return ""
  const record = data as Record<string, unknown>
  const source = record.sourceColumns && typeof record.sourceColumns === "object" && !Array.isArray(record.sourceColumns)
    ? record.sourceColumns as Record<string, unknown> : record
  for (const key of keys) {
    const value = source[key] ?? record[key]
    if (typeof value === "string" && value.trim().length > 0) return value.trim()
  }
  return ""
}
function validDate(input: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(input) && !Number.isNaN(Date.parse(input))
}
function delayStatus(expected: string, actual: string) {
  const days = Math.ceil((Date.parse(actual) - Date.parse(expected)) / 86400000)
  return days <= 0 ? "ضمن المدة" : days <= 3 ? "تأخير بسيط" : "متأخر"
}
function allowed(user: { role?: string }) {
  return [DATA_ENTRY_ROLE, COMPLAINTS_MANAGER_ROLE, SYSTEM_ADMIN_ROLE].includes(user.role as typeof DATA_ENTRY_ROLE)
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  const kind = new URL(request.url).searchParams.get("kind")
  const where = isSystemAdministrator(user) ? {} : { branch: { in: branchNames(user.branch || "") } }
  try {
    if (kind === "boxes") {
      const items = await prisma.fieldBox.findMany({
        where, orderBy: { createdAt: "desc" }, take: 1000,
        select: { boxNumber: true, projectNumber: true, projectName: true, installLocation: true, installDate: true, reasonForPlace: true, chosenBy: true, boxCount: true, sourceType: true, sourceAwarenessId: true, sourceBoxIndex: true, status: true, notInstalledReason: true, branch: true, funder: true, governorate: true, projectTeamSnapshot: true, createdAt: true, attachments: { select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true } } },
      })
      return NextResponse.json({ items })
    }
    if (kind === "minutes") {
      const items = await prisma.boxOpeningMinute.findMany({
        where, orderBy: { createdAt: "desc" }, take: 1000,
        select: { id: true, minuteNumber: true, boxNumber: true, projectNumber: true, projectName: true, openingDate: true, minutesDate: true, deliveryDate: true, entryDate: true, expectedDate: true, totalOperations: true, complaintsCount: true, reportsCount: true, requestsCount: true, proposalsCount: true, inquiriesCount: true, praisesCount: true, acceptedAttachments: true, rejectedAttachments: true, rejectionReasons: true, delayStatus: true, branch: true, projectTeamSnapshot: true, box: { select: { funder: true } }, createdAt: true, attachments: { select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true } } },
      })
      return NextResponse.json({ items: items.map(item => ({ ...item, funder: item.box?.funder || null })) })
    }
    return NextResponse.json({ error: "حدد نوع السجل: boxes أو minutes." }, { status: 400 })
  } catch (error) {
    console.error("Complaint box listing failed", error)
    return NextResponse.json({ error: "تعذر جلب سجلات الصناديق ومحاضر الفتح." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!allowed(user)) return NextResponse.json({ error: "لا تملك صلاحية تسجيل هذه البيانات." }, { status: 403 })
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
      attachments = form.getAll("attachments").filter((value): value is File => value instanceof File && value.size > 0)
    } else {
      const body: unknown = await request.json()
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid")
      payload = body as Record<string, unknown>
    }
  } catch {
    return NextResponse.json({ error: "صيغة البيانات أو المرفقات غير صحيحة." }, { status: 400 })
  }
  if (attachments.length > MAX_ATTACHMENTS) {
    return NextResponse.json({ error: `الحد الأقصى للمرفقات هو ${MAX_ATTACHMENTS} ملفات لكل سجل.` }, { status: 422 })
  }
  const totalAttachmentSize = attachments.reduce((sum, file) => sum + file.size, 0)
  if (attachments.some(file => file.size > MAX_ATTACHMENT_SIZE || !ALLOWED_ATTACHMENT_TYPES.has(file.type))) {
    return NextResponse.json({ error: "المرفقات المسموحة PDF أو JPG أو PNG، وبحد أقصى 8 ميجابايت لكل ملف." }, { status: 422 })
  }
  if (totalAttachmentSize > MAX_TOTAL_ATTACHMENT_SIZE) {
    return NextResponse.json({ error: "إجمالي حجم المرفقات يتجاوز 20 ميجابايت." }, { status: 422 })
  }

  const kind = text(payload.kind, 20)
  const projectNumber = text(payload.projectNumber, 100)
  if (!projectNumber) return NextResponse.json({ error: "رقم المشروع مطلوب." }, { status: 422 })
  const project = await prisma.chmReferenceProject.findUnique({
    where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, active: true, data: true },
  })
  if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط في المرجع المركزي." }, { status: 422 })
  if (!isSystemAdministrator(user) && project.branch && !branchNames(branch).includes(project.branch)) {
    return NextResponse.json({ error: "المشروع لا يتبع نطاق فرعك." }, { status: 403 })
  }

  async function projectTeamSnapshot(projectNumber: string, rawIds: unknown) {
    const ids = Array.isArray(rawIds) ? Array.from(new Set(rawIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0).map(value => value.trim()))) : []
    if (!ids.length) return []
    const assignments = await prisma.projectTeamAssignment.findMany({
      where: { id: { in: ids }, projectNumber, active: true },
      select: { id: true, staffCode: true, fullName: true, userId: true, role: { select: { roleCode: true, roleName: true } } },
    })
    if (assignments.length !== ids.length) throw new Error("INVALID_PROJECT_TEAM")
    return assignments.map(member => ({
      assignmentId: member.id, roleCode: member.role.roleCode, roleName: member.role.roleName,
      staffCode: member.staffCode, fullName: member.fullName, userId: member.userId,
    }))
  }

  try {
    if (kind === "box") {
      const reportedBoxNumber = text(payload.boxNumber, 100)
      const boxNumber = reportedBoxNumber || `SYS-MAN-${randomUUID()}`
      const installDate = text(payload.installDate, 10)
      const boxCount = count(payload.boxCount)
      const installLocation = text(payload.installLocation, 500)
      const reasonForPlace = text(payload.reasonForPlace, 1000)
      const chosenBy = text(payload.chosenBy, 300)
      const status = text(payload.status, 50) || "يعمل"
      const notInstalledReason = text(payload.notInstalledReason, 1000)
      const allowedStatuses = new Set(["يعمل", "متوقف مؤقتاً", "لم تُركّب"])
      const notInstalled = status === "لم تُركّب"
      let teamSnapshot: Array<Record<string, unknown>> = []
      try { teamSnapshot = await projectTeamSnapshot(projectNumber, payload.teamAssignmentIds) }
      catch { return NextResponse.json({ error: "توجد عضوية فريق غير صالحة أو غير نشطة لهذا المشروع." }, { status: 422 }) }
      if (!allowedStatuses.has(status)) {
        return NextResponse.json({ error: "حالة الصندوق غير معتمدة." }, { status: 422 })
      }
      if (notInstalled) {
        if (!notInstalledReason) return NextResponse.json({ error: "اذكر سبب عدم تركيب الصندوق." }, { status: 422 })
      } else if (!validDate(installDate) || boxCount < 1 || !installLocation || !reasonForPlace || !chosenBy) {
        return NextResponse.json({ error: "أكمل تاريخ التركيب والعدد ومكان التعليق وسبب اختياره ومن اختار المكان." }, { status: 422 })
      }
      const item = await prisma.$transaction(async tx => {
        const created = await tx.fieldBox.create({
          data: {
            boxNumber, projectNumber, projectName: project.projectName,
            installLocation: notInstalled ? "" : installLocation, installDate: notInstalled ? "" : installDate,
            reasonForPlace: notInstalled ? "" : reasonForPlace, chosenBy: notInstalled ? "" : chosenBy,
            boxCount: notInstalled ? 0 : boxCount, branch, status,
            notInstalledReason: notInstalled ? notInstalledReason : null,
            projectTeamSnapshot: teamSnapshot as never,
            funder: projectDataText(project.data, ["الممول", "funder", "donor"]),
            governorate: projectDataText(project.data, ["المحافظة", "governorate"]),
          },
        })
        const savedAttachments = []
        for (const file of attachments) {
          savedAttachments.push(await tx.fieldBoxAttachment.create({
            data: { boxNumber: created.boxNumber, fileName: file.name.slice(0, 255), mimeType: file.type, fileSize: file.size, fileContent: Buffer.from(await file.arrayBuffer()) },
            select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true },
          }))
        }
        await tx.auditLog.create({
          data: { operationId: created.id, action: "FIELD_BOX_CREATED", performedBy: user.id, details: JSON.stringify({ reportedBoxNumber: reportedBoxNumber || null, boxRecordKey: created.boxNumber, projectNumber, attachmentCount: savedAttachments.length }) },
        })
        return { ...created, attachments: savedAttachments }
      })
      return NextResponse.json({ message: "تم تسجيل الصندوق ومرفقاته.", item }, { status: 201 })
    }

    if (kind === "minute") {
      const boxNumber = text(payload.boxNumber, 100)
      const openingDate = text(payload.openingDate, 10)
      const expectedDate = text(payload.expectedDate, 10)
      const minutesDate = text(payload.minutesDate, 10)
      const deliveryDate = text(payload.deliveryDate, 10)
      const entryDate = text(payload.entryDate, 10) || new Date().toISOString().slice(0, 10)
      const totalOperations = count(payload.totalAccepted)
      const accepted = {
        complaints: count(payload.complaints), reports: count(payload.reports), requests: count(payload.requests),
        proposals: count(payload.proposals), inquiries: count(payload.inquiries), praises: count(payload.praises),
      }
      const rejected = count(payload.totalRejected)
      const distributed = Object.values(accepted).reduce((sum, value) => sum + value, 0)
      if (!boxNumber || ![openingDate, expectedDate, minutesDate, deliveryDate, entryDate].every(validDate) ||
          [totalOperations, rejected, ...Object.values(accepted)].some(value => value < 0) ||
          distributed !== totalOperations || !text(payload.openingCommittee, 1000) ||
          attachments.length === 0 || (rejected > 0 && !text(payload.rejectionReason, 2000))) {
        return NextResponse.json({ error: "يلزم استكمال الصندوق والتواريخ واللجنة والأعداد، وإرفاق ملف واحد على الأقل، وذكر سبب الرفض عند وجود وثائق مرفوضة." }, { status: 422 })
      }
      let teamSnapshot: Array<Record<string, unknown>> = []
      try { teamSnapshot = await projectTeamSnapshot(projectNumber, payload.teamAssignmentIds) }
      catch { return NextResponse.json({ error: "توجد عضوية فريق غير صالحة أو غير نشطة لهذا المشروع." }, { status: 422 }) }
      const box = await prisma.fieldBox.findFirst({
        where: { boxNumber, ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames(branch) } }) },
        select: { boxNumber: true, projectNumber: true, projectName: true, branch: true },
      })
      if (!box) return NextResponse.json({ error: "الصندوق غير موجود ضمن نطاق فرعك." }, { status: 404 })
      if (box.projectNumber !== projectNumber) return NextResponse.json({ error: "المشروع المحدد لا يطابق مشروع الصندوق." }, { status: 422 })

      const item = await prisma.$transaction(async tx => {
        const minuteNumber = `MIN-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`
        const created = await tx.boxOpeningMinute.create({
          data: {
            minuteNumber, boxNumber, projectNumber: box.projectNumber, projectName: box.projectName,
            openingDate, expectedDate, deliveryDate, entryDate, minutesDate,
            openingCommittee: text(payload.openingCommittee, 1000), branch,
            totalOperations, complaintsCount: accepted.complaints, reportsCount: accepted.reports,
            requestsCount: accepted.requests, proposalsCount: accepted.proposals, inquiriesCount: accepted.inquiries,
            praisesCount: accepted.praises, acceptedAttachments: totalOperations,
            rejectedAttachments: rejected, totalDocuments: totalOperations + rejected,
            rejectionReasons: text(payload.rejectionReason, 2000) || null,
            delayStatus: delayStatus(expectedDate, openingDate), projectTeamSnapshot: teamSnapshot as never,
          },
        })
        const savedAttachments = []
        for (const file of attachments) {
          savedAttachments.push(await tx.boxOpeningMinuteAttachment.create({
            data: { minuteId: created.id, fileName: file.name.slice(0, 255), mimeType: file.type, fileSize: file.size, fileContent: Buffer.from(await file.arrayBuffer()) },
            select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true },
          }))
        }
        await tx.auditLog.create({
          data: { operationId: created.id, action: "BOX_OPENING_MINUTE_CREATED", performedBy: user.id, details: JSON.stringify({ minuteNumber, boxNumber, projectNumber, attachmentCount: savedAttachments.length }) },
        })
        return { ...created, attachments: savedAttachments }
      })
      return NextResponse.json({ message: "تم حفظ محضر الفتح ومرفقاته.", item }, { status: 201 })
    }
    return NextResponse.json({ error: "نوع العملية غير معروف." }, { status: 400 })
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_PROJECT_TEAM") {
      return NextResponse.json({ error: "توجد عضوية فريق غير صالحة أو غير نشطة لهذا المشروع." }, { status: 422 })
    }
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "رقم الصندوق أو المحضر مسجل مسبقاً." }, { status: 409 })
    }
    console.error("Complaint box save failed", error)
    return NextResponse.json({ error: "تعذر حفظ البيانات في قاعدة البيانات." }, { status: 500 })
  }
}
