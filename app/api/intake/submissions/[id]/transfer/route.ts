import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function canReview(role?: string) {
  return [COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(role as never)
}
function text(value: unknown, max = 5000) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}
function branchNames(branch: string) {
  const item = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(value => value.name === branch)
  return item ? [item.key, item.name] : [branch]
}
function payloadObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canReview(user.role)) return NextResponse.json({ error: "لا تملك صلاحية ترحيل المدخلات." }, { status: 403 })
  if (!isSystemAdministrator(user) && user.role !== GENERAL_ADMIN_ROLE && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }
  const { id } = await params
  const submission = await prisma.externalSubmission.findFirst({
    where: { id, ...(isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE ? {} : { branch: { in: branchNames(user.branch || "") } }) },
    include: { attachments: true },
  })
  if (!submission) return NextResponse.json({ error: "المدخل غير موجود أو خارج نطاق صلاحياتك." }, { status: 404 })
  if (submission.status !== "APPROVED_FOR_TRANSFER") return NextResponse.json({ error: "يجب اعتماد المدخل للمراجعة والترحيل أولاً." }, { status: 409 })

  const payload = payloadObject(submission.payload)
  const projectNumber = text(payload.projectNumber ?? payload.projectNo, 100)
  let targetRecordId = ""
  let targetRecordType = ""

  try {
    if (submission.module === "OPERATIONS") {
      const type = text(payload.type, 80)
      const applicantName = text(payload.applicantName ?? payload.name, 200)
      const phone = text(payload.phone, 30)
      const subject = text(payload.subject, 500)
      const description = text(payload.description ?? payload.summary, 10000)
      const governorate = text(payload.governorate ?? payload.province, 100)
      const directorate = text(payload.directorate, 150)
      const subDistrict = text(payload.subDistrict ?? payload.isolation, 150)
      const village = text(payload.villageOrNeighborhood ?? payload.village, 200)
      if (!type || applicantName.length < 2 || !phone || !subject || !description || !governorate || !directorate || !subDistrict || !village || !projectNumber) {
        return NextResponse.json({ error: "لا يمكن ترحيل العملية: أكمل النوع وبيانات مقدمها والهاتف والموقع والموضوع والملخص والمشروع." }, { status: 422 })
      }
      const project = await prisma.chmReferenceProject.findUnique({ where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, active: true } })
      if (!project || !project.active) return NextResponse.json({ error: "لا يمكن الترحيل: المشروع غير موجود أو غير نشط في المرجع المركزي." }, { status: 422 })
      if (project.branch && !branchNames(submission.branch).includes(project.branch) && !isSystemAdministrator(user)) {
        return NextResponse.json({ error: "المشروع المحدد لا يتبع فرع المدخل." }, { status: 403 })
      }
      const row = await prisma.$transaction(async tx => {
        const created = await tx.complaintOperation.create({
          data: {
            operationNumber: `CMP-${new Date().getFullYear()}-${submission.submissionNumber.slice(-8)}`,
            type, status: "RECEIVED", priority: "MEDIUM", channel: text(payload.channel, 120) || submission.source,
            applicantName, gender: text(payload.gender, 40), phone,
            secondaryPhone: text(payload.secondaryPhone ?? payload.altPhone, 30) || null,
            citizenEmail: text(payload.email, 200) || null,
            applicantRole: text(payload.applicantRole ?? payload.capacity, 100) || null,
            defendant: text(payload.defendant ?? payload.accusedPerson, 300) || null,
            governorate, directorate, subDistrict, villageOrNeighborhood: village,
            location: [governorate, directorate, subDistrict, village].join(" - "),
            subject, description, projectNumber: project.projectNumber, projectName: project.projectName,
            branch: submission.branch,
            additionalData: JSON.stringify({ externalSubmissionId: submission.id, externalSubmissionNumber: submission.submissionNumber, source: submission.source, workflowStatus: "APPROVED", originalStageStatus: "RECEIVED" }),
            attachments: submission.attachments.length ? { create: submission.attachments.map(file => ({
              stage: "RECEIPT", fileName: file.fileName, mimeType: file.mimeType, fileSize: file.fileSize, fileContent: file.fileContent,
            })) } : undefined,
          },
          select: { id: true, operationNumber: true },
        })
        await tx.externalSubmission.update({ where: { id }, data: { status: "TRANSFERRED", targetRecordId: created.id, targetRecordType: "ComplaintOperation", reviewedAt: new Date(), reviewedById: user.id, reviewedByName: user.name || user.id } })
        await tx.auditLog.create({ data: { operationId: created.id, action: "EXTERNAL_SUBMISSION_TRANSFERRED", performedBy: user.name || user.id, details: JSON.stringify({ submissionId: id, submissionNumber: submission.submissionNumber, source: submission.source }) } })
        return created
      })
      targetRecordId = row.id
      targetRecordType = "ComplaintOperation"
      return NextResponse.json({ message: "تم ترحيل العملية إلى سجل العمليات بالحالة «مستلمة».", item: { ...row, status: "RECEIVED" } })
    }

    if (submission.module === "MONITORING") {
      const start = new Date(text(payload.visitStartDate ?? payload.startDate, 40))
      const end = new Date(text(payload.visitEndDate ?? payload.endDate, 40))
      const team = text(payload.team, 500)
      const goal = text(payload.goal, 2000)
      const result = text(payload.result, 10000)
      if (!projectNumber || !team || !goal || result.length < 5 || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
        return NextResponse.json({ error: "بيانات المتابعة ناقصة: المشروع والفترة والفريق والهدف والنتيجة مطلوبة." }, { status: 422 })
      }
      const project = await prisma.chmReferenceProject.findUnique({ where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, active: true } })
      if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط." }, { status: 422 })
      if (project.branch && !branchNames(submission.branch).includes(project.branch) && !isSystemAdministrator(user)) return NextResponse.json({ error: "المشروع لا يتبع فرع المدخل." }, { status: 403 })
      const row = await prisma.$transaction(async tx => {
        const created = await tx.fieldMonitoringVisit.create({
          data: {
            projectNumber, projectName: project.projectName, visitStartDate: start, visitEndDate: end,
            location: text(payload.location, 500) || null, team, goal, result, branch: submission.branch,
            createdById: user.id, createdByName: user.name || user.id,
          }, select: { id: true, projectNumber: true, projectName: true },
        })
        if (submission.attachments.length) await tx.fieldMonitoringAttachment.createMany({ data: submission.attachments.map(file => ({
          visitId: created.id, fileName: file.fileName, mimeType: file.mimeType, fileSize: file.fileSize, fileContent: file.fileContent,
        })) })
        await tx.externalSubmission.update({ where: { id }, data: { status: "TRANSFERRED", targetRecordId: created.id, targetRecordType: "FieldMonitoringVisit", reviewedAt: new Date(), reviewedById: user.id, reviewedByName: user.name || user.id } })
        await tx.auditLog.create({ data: { operationId: created.id, action: "EXTERNAL_SUBMISSION_TRANSFERRED", performedBy: user.name || user.id, details: JSON.stringify({ submissionId: id, submissionNumber: submission.submissionNumber, module: submission.module }) } })
        return created
      })
      targetRecordId = row.id
      targetRecordType = "FieldMonitoringVisit"
      return NextResponse.json({ message: "تم ترحيل تقرير المتابعة إلى سجلات المتابعة والتقييم.", item: row })
    }

    if (submission.module === "INVENTORY") {
      const itemName = text(payload.itemName, 200)
      const unit = text(payload.unit, 80)
      const purpose = text(payload.purpose, 2000)
      const quantity = Number(payload.requestedQuantity ?? payload.quantity)
      if (!itemName || !unit || !purpose || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000 || !projectNumber) {
        return NextResponse.json({ error: "بيانات طلب المخزون ناقصة أو الكمية ليست عدداً صحيحاً موجباً." }, { status: 422 })
      }
      const project = await prisma.chmReferenceProject.findUnique({ where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, active: true } })
      if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط." }, { status: 422 })
      if (project.branch && !branchNames(submission.branch).includes(project.branch) && !isSystemAdministrator(user)) return NextResponse.json({ error: "المشروع لا يتبع فرع المدخل." }, { status: 403 })
      const row = await prisma.$transaction(async tx => {
        const created = await tx.inventoryRequest.create({
          data: {
            requestNumber: `IR-${new Date().getUTCFullYear()}-${submission.submissionNumber.slice(-8)}`,
            branch: submission.branch, itemName, unit, requestedQuantity: quantity, purpose,
            projectNumber, projectName: project.projectName, createdById: user.id, createdByName: user.name || user.id,
            notes: text(payload.notes, 2000) || null,
          }, select: { id: true, requestNumber: true },
        })
        await tx.externalSubmission.update({ where: { id }, data: { status: "TRANSFERRED", targetRecordId: created.id, targetRecordType: "InventoryRequest", reviewedAt: new Date(), reviewedById: user.id, reviewedByName: user.name || user.id } })
        await tx.auditLog.create({ data: { operationId: created.id, action: "EXTERNAL_SUBMISSION_TRANSFERRED", performedBy: user.name || user.id, details: JSON.stringify({ submissionId: id, submissionNumber: submission.submissionNumber, module: submission.module }) } })
        return created
      })
      targetRecordId = row.id
      targetRecordType = "InventoryRequest"
      return NextResponse.json({ message: "تم ترحيل طلب المخزون إلى سجل الطلبات بحالة المراجعة.", item: row })
    }

    return NextResponse.json({ error: "تم قبول المدخل، لكن ترحيله لهذا المحور لم يُفعّل بعد؛ لم تُنشأ أي بيانات تشغيلية." }, { status: 409 })
  } catch (error) {
    console.error("External submission transfer failed", { id, targetRecordId, targetRecordType, error })
    return NextResponse.json({ error: "تعذر ترحيل المدخل. لم يتم تأكيد اكتمال الترحيل." }, { status: 500 })
  }
}
