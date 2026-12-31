import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

class TransferConflictError extends Error {
  constructor() {
    super("External submission is no longer approved for transfer")
    this.name = "TransferConflictError"
  }
}

function canReview(role?: string) {
  return [COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(role as never)
}
function text(value: unknown, max = 5000) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}
function branchNames(branch: string) {
  const item = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(value => value.name === branch)
  return item ? Array.from(new Set([item.key, item.name, ...(item.key === "Mukalla" ? ["فرع حضرموت"] : [])])) : [branch]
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
  const targetBranch = branchNames(submission.branch)[1] || submission.branch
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
      const requestedPriority = text(payload.priority, 20)
      const priority = ["LOW", "MEDIUM", "HIGH"].includes(requestedPriority) ? requestedPriority : "MEDIUM"
      const governorate = text(payload.governorate ?? payload.province, 100)
      const directorate = text(payload.directorate, 150)
      const subDistrict = text(payload.subDistrict ?? payload.isolation, 150)
      const village = text(payload.villageOrNeighborhood ?? payload.village, 200)
      if (!type || applicantName.length < 2 || !/^\d{9}$/.test(phone) || !subject || !description || !governorate || !directorate || !subDistrict || !village || !projectNumber) {
        return NextResponse.json({ error: "لا يمكن ترحيل العملية: أكمل النوع وبيانات مقدمها والهاتف والموقع والموضوع والملخص والمشروع." }, { status: 422 })
      }
      if (["شكوى", "بلاغ"].includes(type) && submission.attachments.length === 0) return NextResponse.json({ error: "لا يمكن ترحيل الشكوى أو البلاغ دون مرفق استقبال." }, { status: 422 })
      const branchConfig = BRANCHES[submission.branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === submission.branch)
      if (branchConfig && branchConfig.key !== "General" && !branchConfig.provinces.includes(governorate)) return NextResponse.json({ error: "الموقع المحدد خارج نطاق فرع الاستقبال." }, { status: 422 })
      const location = await prisma.chmReferenceLocation.findFirst({ where: { active: true, governorate, directorate, subDistrict, village } })
      if (!location) return NextResponse.json({ error: "الموقع غير مطابق للمرجع المركزي؛ صحح المحافظة والمديرية والعزلة والقرية قبل الترحيل." }, { status: 422 })
      const duplicate = await prisma.complaintOperation.findFirst({
        where: { branch: targetBranch, type, phone, subject: { equals: subject, mode: "insensitive" }, status: { not: "CLOSED" } },
        select: { operationNumber: true, status: true },
      })
      if (duplicate) return NextResponse.json({ error: `اشتباه تكرار: توجد عملية ${duplicate.operationNumber} بالهاتف والموضوع نفسيهما. راجع السجل قبل الترحيل.` }, { status: 409 })
      const project = await prisma.chmReferenceProject.findUnique({ where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, active: true } })
      if (!project || !project.active) return NextResponse.json({ error: "لا يمكن الترحيل: المشروع غير موجود أو غير نشط في المرجع المركزي." }, { status: 422 })
      if (project.branch && !branchNames(submission.branch).includes(project.branch) && !isSystemAdministrator(user)) {
        return NextResponse.json({ error: "المشروع المحدد لا يتبع فرع المدخل." }, { status: 403 })
      }
      const row = await prisma.$transaction(async tx => {
        // Atomically claim the approved submission before creating its target record.
        // Concurrent transfer requests can no longer create duplicate operational rows.
        const claim = await tx.externalSubmission.updateMany({
          where: { id, status: "APPROVED_FOR_TRANSFER" },
          data: { status: "TRANSFERRING" },
        })
        if (claim.count !== 1) throw new TransferConflictError()
        const created = await tx.complaintOperation.create({
          data: {
            operationNumber: `CMP-${new Date().getFullYear()}-${submission.submissionNumber.slice(-8)}`,
            type, status: "RECEIVED", priority, channel: text(payload.channel, 120) || submission.source,
            applicantName, gender: text(payload.gender, 40), phone,
            secondaryPhone: text(payload.secondaryPhone ?? payload.altPhone, 30) || null,
            citizenEmail: text(payload.email, 200) || null,
            applicantRole: text(payload.applicantRole ?? payload.capacity, 100) || null,
            defendant: text(payload.defendant ?? payload.accusedPerson, 300) || null,
            governorate, directorate, subDistrict, villageOrNeighborhood: village,
            location: [governorate, directorate, subDistrict, village].join(" - "),
            subject, description, projectNumber: project.projectNumber, projectName: project.projectName,
            branch: targetBranch,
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

    if (submission.module === "FIELD_ADMINISTRATION") {
      const pickText = (...keys: string[]) => {
        for (const key of keys) {
          const value = payload[key]
          if (typeof value === "string" && value.trim()) return value.trim()
        }
        return ""
      }
      const awarenessType = pickText("awarenessType", "نوع التوعية")
      const projectType = pickText("projectType", "نوع المشروع")
      const facilitator = pickText("facilitator", "awarenessExecutor", "منفذ التوعية")
      const committeeType = pickText("committeeType", "نوع اللجنة")
      const startValue = pickText("startDate", "تاريخ البدء")
      const endValue = pickText("endDate", "تاريخ الانتهاء")
      const activityStatus = pickText("activityStatus", "حالة النشاط")
      const activityTypeDetail = pickText("activityTypeDetail", "نوع النشاط التفصيلي")
      const trainingLocation = pickText("trainingLocation", "مكان التدريب", "العنوان")
      const description = pickText("description", "activityDescription", "وصف النشاط")
      const startDate = startValue ? new Date(startValue) : null
      const endDate = endValue ? new Date(endValue) : null
      const count = (...keys: string[]) => {
        for (const key of keys) if (payload[key] !== undefined && payload[key] !== null && payload[key] !== "") return Number(payload[key])
        return 0
      }
      const traineesMale = count("traineesMale", "المتدربين ذكور")
      const traineesFemale = count("traineesFemale", "المتدربين اناث")
      const directMale = count("directMale", "عدد المستفيدين المباشرين الذكور")
      const directFemale = count("directFemale", "عدد المستفيدين المباشرين الاناث")
      const indirectMale = count("indirectMale", "عدد المستفيدين الغير مباشرين الذكور")
      const indirectFemale = count("indirectFemale", "عدد المستفيدين الغير مباشرين الاناث")
      const totalTrainees = count("totalTrainees", "اجمالي المتدربين") || traineesMale + traineesFemale
      const directBeneficiaries = count("directBeneficiaries", "اجمالي المستفيدين المباشرين") || directMale + directFemale
      const indirectBeneficiaries = count("indirectBeneficiaries", "اجمالي المستفيدين الغير مباشرين") || indirectMale + indirectFemale
      const postersCount = count("postersCount", "عدد الملصقات")
      const brochuresCount = count("brochuresCount", "عدد البروشورات")
      const boxesCount = count("boxesCount", "عدد الصناديق")
      const counts = [traineesMale, traineesFemale, totalTrainees, directMale, directFemale, directBeneficiaries, indirectMale, indirectFemale, indirectBeneficiaries, postersCount, brochuresCount, boxesCount]
      if (!projectNumber || !awarenessType || !projectType || !facilitator || !activityStatus || !activityTypeDetail || !trainingLocation || !description || !startDate || !endDate || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate || counts.some(value => !Number.isSafeInteger(value) || value < 0 || value > 1000000)) {
        return NextResponse.json({ error: "بيانات الإدارة الميدانية ناقصة أو غير صحيحة؛ تحقق من المشروع ونوع التوعية ونوع المشروع والمنفذ والفترة وحالة النشاط والتفاصيل والمكان والأعداد." }, { status: 422 })
      }
      const project = await prisma.chmReferenceProject.findUnique({ where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, active: true } })
      if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط في المرجع المركزي." }, { status: 422 })
      if (project.branch && !branchNames(submission.branch).includes(project.branch) && !isSystemAdministrator(user)) return NextResponse.json({ error: "المشروع المحدد لا يتبع فرع المدخل." }, { status: 403 })
      const branchConfig = BRANCHES[submission.branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === submission.branch)
      const recordNumber = pickText("recordNumber", "رقم السجل") || `FA-${submission.submissionNumber.slice(-8)}`
      const duplicate = await prisma.fieldAdministrationRecord.findUnique({ where: { recordNumber }, select: { id: true } })
      if (duplicate) return NextResponse.json({ error: "رقم سجل الإدارة الميدانية مستخدم مسبقاً." }, { status: 409 })
      const row = await prisma.$transaction(async tx => {
        // Atomically claim the approved submission before creating its target record.
        // Concurrent transfer requests can no longer create duplicate operational rows.
        const claim = await tx.externalSubmission.updateMany({
          where: { id, status: "APPROVED_FOR_TRANSFER" },
          data: { status: "TRANSFERRING" },
        })
        if (claim.count !== 1) throw new TransferConflictError()
        const created = await tx.fieldAdministrationRecord.create({
          data: {
            recordNumber, branch: targetBranch, projectNumber, projectName: project.projectName,
            awarenessType, projectType, facilitator, committeeType: committeeType || null,
            startDate, endDate, activityStatus, activityTypeDetail, trainingLocation, description,
            totalTrainees, directBeneficiaries, indirectBeneficiaries, postersCount, brochuresCount, boxesCount,
            status: "APPROVED", payload: { ...payload, traineesMale, traineesFemale, totalTrainees, branchProvinceScope: branchConfig?.provinces || [] } as never,
            createdById: user.id, createdByName: user.name || user.id, approvedAt: new Date(), approvedBy: user.name || user.id,
            attachments: submission.attachments.length ? { create: submission.attachments.map(file => ({
              fileName: file.fileName, mimeType: file.mimeType, fileSize: file.fileSize, fileContent: file.fileContent,
            })) } : undefined,
          },
          select: { id: true, recordNumber: true, projectNumber: true, projectName: true },
        })
        await tx.externalSubmission.update({ where: { id }, data: { status: "TRANSFERRED", targetRecordId: created.id, targetRecordType: "FieldAdministrationRecord", reviewedAt: new Date(), reviewedById: user.id, reviewedByName: user.name || user.id } })
        await tx.auditLog.create({ data: { operationId: created.id, action: "EXTERNAL_SUBMISSION_TRANSFERRED", performedBy: user.name || user.id, details: JSON.stringify({ submissionId: id, submissionNumber: submission.submissionNumber, module: submission.module }) } })
        return created
      })
      return NextResponse.json({ message: "تم ترحيل سجل الإدارة الميدانية وفق حقول القالب التشغيلي.", item: row })
    }

    if (submission.module === "AWARENESS_REPORT") {
      const activityDate = text(payload.awarenessDate ?? payload.activityDate, 30)
      const goal = text(payload.activityObjective ?? payload.activityGoal ?? payload.goal, 3000)
      const topic = text(payload.activitySubject ?? payload.topic, 1000)
      const governorate = text(payload.governorate, 100)
      const directorate = text(payload.directorate, 150)
      const mode = text(payload.awarenessMode ?? payload.awarenessType, 100)
      const projectCategory = text(payload.projectType ?? payload.projectCategory, 100)
      const place = text(payload.awarenessPlace ?? payload.location, 500)
      const targetAudience = text(payload.brochuresTarget ?? payload.targetAudience, 1000)
      const duration = text(payload.activityDuration ?? payload.duration, 100)
      const description = text(payload.awarenessDescription ?? payload.description, 10000)
      const menCount = Number(payload.menCount ?? payload.males ?? 0)
      const womenCount = Number(payload.womenCount ?? payload.females ?? 0)
      const direct = Number(payload.directBeneficiaries ?? 0)
      const indirect = Number(payload.indirectBeneficiaries ?? 0)
      const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(activityDate) && !Number.isNaN(Date.parse(activityDate))
      const countsValid = [menCount, womenCount, direct, indirect].every(value => Number.isSafeInteger(value) && value >= 0 && value <= 1000000)
      if (!projectNumber || !dateValid || !goal || !topic || !governorate || !directorate || !mode || !projectCategory || !place || !targetAudience || !duration || !description || !countsValid) {
        return NextResponse.json({ error: "بيانات تقرير التوعية ناقصة أو غير صحيحة؛ تحقق من المشروع والتاريخ والموقع ونوع التوعية والهدف والموضوع والفئات والأعداد والوصف." }, { status: 422 })
      }
      const location = await prisma.chmReferenceLocation.findFirst({ where: { active: true, governorate, directorate } })
      if (!location) return NextResponse.json({ error: "الموقع غير مطابق لمرجع المواقع المركزي." }, { status: 422 })
      const project = await prisma.chmReferenceProject.findUnique({ where: { projectNumber }, select: { projectNumber: true, projectName: true, branch: true, data: true, active: true } })
      if (!project || !project.active) return NextResponse.json({ error: "المشروع غير موجود أو غير نشط." }, { status: 422 })
      if (project.branch && !branchNames(submission.branch).includes(project.branch) && !isSystemAdministrator(user)) return NextResponse.json({ error: "المشروع لا يتبع فرع المدخل." }, { status: 403 })
      const projectData = payloadObject(project.data)
      const sector = text(payload.sector ?? projectData.sector ?? projectData["القطاع"], 200)
      const row = await prisma.$transaction(async tx => {
        // Atomically claim the approved submission before creating its target record.
        // Concurrent transfer requests can no longer create duplicate operational rows.
        const claim = await tx.externalSubmission.updateMany({
          where: { id, status: "APPROVED_FOR_TRANSFER" },
          data: { status: "TRANSFERRING" },
        })
        if (claim.count !== 1) throw new TransferConflictError()
        const created = await tx.fieldAwareness.create({
          data: {
            projectNumber, projectName: project.projectName, sector, governorate, directorate,
            awarenessType: mode.includes("تكرار") ? "التوعية المتكررة" : "التوعية الأساسية",
            projectCategory, activityDate, location: place, targetAudience, activityGoal: goal, topic, duration,
            totalBeneficiaries: menCount + womenCount, menCount, womenCount,
            directBeneficiaries: direct, indirectBeneficiaries: indirect, description,
            attachments: submission.attachments.length ? submission.attachments.map(file => file.fileName).join(", ") : null,
            status: "مسجل", branch: targetBranch, details: { ...payload, externalSubmissionId: submission.id } as never,
            hasBox: false, boxCount: 0,
            files: submission.attachments.length ? { create: submission.attachments.map(file => ({
              fileName: file.fileName, mimeType: file.mimeType, fileSize: file.fileSize, fileContent: file.fileContent,
            })) } : undefined,
          },
          select: { id: true, projectNumber: true, projectName: true, status: true },
        })
        await tx.externalSubmission.update({ where: { id }, data: { status: "TRANSFERRED", targetRecordId: created.id, targetRecordType: "FieldAwareness", reviewedAt: new Date(), reviewedById: user.id, reviewedByName: user.name || user.id } })
        await tx.auditLog.create({ data: { operationId: created.id, action: "EXTERNAL_SUBMISSION_TRANSFERRED", performedBy: user.name || user.id, details: JSON.stringify({ submissionId: id, submissionNumber: submission.submissionNumber, module: submission.module }) } })
        return created
      })
      return NextResponse.json({ message: "تم ترحيل تقرير التوعية إلى سجل التوعية الميدانية.", item: row })
    }

    if (submission.module === "BOX_OPENING_MINUTES") {
      const boxNumber = text(payload.boxNumber, 100)
      const minuteNumber = text(payload.minuteNumber, 100) || `MIN-${submission.submissionNumber.slice(-8)}`
      const numeric = (key: string) => Number(payload[key] ?? 0)
      const counts = ["totalOperations", "complaintsCount", "reportsCount", "requestsCount", "proposalsCount", "inquiriesCount", "praisesCount", "acceptedAttachments", "rejectedAttachments"].map(key => numeric(key))
      const dates = ["openingDate", "expectedDate", "deliveryDate", "entryDate"].map(key => text(payload[key], 30))
      const committee = text(payload.openingCommittee, 2000)
      if (!boxNumber || !projectNumber || !committee || dates.some(value => !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) || counts.some(value => !Number.isSafeInteger(value) || value < 0 || value > 1000000)) {
        return NextResponse.json({ error: "بيانات محضر فتح الصندوق ناقصة أو غير صحيحة؛ يلزم رقم الصندوق والمشروع واللجنة والتواريخ والأعداد." }, { status: 422 })
      }
      const box = await prisma.fieldBox.findFirst({ where: { boxNumber, ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames(submission.branch) } }) }, select: { boxNumber: true, projectNumber: true, projectName: true, branch: true } })
      if (!box) return NextResponse.json({ error: "الصندوق غير موجود في سجل الفرع." }, { status: 422 })
      if (box.projectNumber !== projectNumber) return NextResponse.json({ error: "المشروع المحدد لا يطابق المشروع المرتبط بالصندوق." }, { status: 422 })
      const row = await prisma.$transaction(async tx => {
        // Atomically claim the approved submission before creating its target record.
        // Concurrent transfer requests can no longer create duplicate operational rows.
        const claim = await tx.externalSubmission.updateMany({
          where: { id, status: "APPROVED_FOR_TRANSFER" },
          data: { status: "TRANSFERRING" },
        })
        if (claim.count !== 1) throw new TransferConflictError()
        const created = await tx.boxOpeningMinute.create({
          data: {
            minuteNumber, boxNumber, projectNumber, projectName: box.projectName,
            openingDate: dates[0], expectedDate: dates[1], deliveryDate: dates[2], entryDate: dates[3],
            openingCommittee: committee, branch: targetBranch,
            totalOperations: counts[0], complaintsCount: counts[1], reportsCount: counts[2], requestsCount: counts[3],
            proposalsCount: counts[4], inquiriesCount: counts[5], praisesCount: counts[6],
            acceptedAttachments: counts[7], rejectedAttachments: counts[8],
            rejectionReasons: text(payload.rejectionReasons, 3000) || null,
            minuteAttachment: submission.attachments.map(file => file.fileName).join(", ") || null,
            minutesDate: text(payload.minutesDate, 30), totalDocuments: Number(payload.totalDocuments ?? 0),
            delayStatus: text(payload.delayStatus, 100) || "ضمن المدة",
            deliveredBy: text(payload.deliveredBy, 200) || null,
            deliveryMethod: text(payload.deliveryMethod, 100) || "يدوياً",
            deliveryDelayReason: text(payload.deliveryDelayReason, 1000) || null,
            openingDelayReason: text(payload.openingDelayReason, 1000) || null,
            submittedVia: submission.source,
          },
          select: { id: true, minuteNumber: true, boxNumber: true },
        })
        if (submission.attachments.length) await tx.boxOpeningMinuteAttachment.createMany({ data: submission.attachments.map(file => ({
          minuteId: created.id, fileName: file.fileName, mimeType: file.mimeType, fileSize: file.fileSize, fileContent: file.fileContent,
        })) })
        await tx.externalSubmission.update({ where: { id }, data: { status: "TRANSFERRED", targetRecordId: created.id, targetRecordType: "BoxOpeningMinute", reviewedAt: new Date(), reviewedById: user.id, reviewedByName: user.name || user.id } })
        await tx.auditLog.create({ data: { operationId: created.id, action: "EXTERNAL_SUBMISSION_TRANSFERRED", performedBy: user.name || user.id, details: JSON.stringify({ submissionId: id, submissionNumber: submission.submissionNumber, module: submission.module }) } })
        return created
      })
      return NextResponse.json({ message: "تم ترحيل محضر فتح الصندوق إلى السجل المركزي.", item: row })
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
        // Atomically claim the approved submission before creating its target record.
        // Concurrent transfer requests can no longer create duplicate operational rows.
        const claim = await tx.externalSubmission.updateMany({
          where: { id, status: "APPROVED_FOR_TRANSFER" },
          data: { status: "TRANSFERRING" },
        })
        if (claim.count !== 1) throw new TransferConflictError()
        const created = await tx.fieldMonitoringVisit.create({
          data: {
            projectNumber, projectName: project.projectName, visitStartDate: start, visitEndDate: end,
            location: text(payload.location, 500) || null, team, goal, result, branch: targetBranch,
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
        // Atomically claim the approved submission before creating its target record.
        // Concurrent transfer requests can no longer create duplicate operational rows.
        const claim = await tx.externalSubmission.updateMany({
          where: { id, status: "APPROVED_FOR_TRANSFER" },
          data: { status: "TRANSFERRING" },
        })
        if (claim.count !== 1) throw new TransferConflictError()
        const created = await tx.inventoryRequest.create({
          data: {
            requestNumber: `IR-${new Date().getUTCFullYear()}-${submission.submissionNumber.slice(-8)}`,
            branch: targetBranch, itemName, unit, requestedQuantity: quantity, purpose,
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
    if (error instanceof TransferConflictError) {
      return NextResponse.json({ error: "تم ترحيل المدخل مسبقاً أو أن حالته لم تعد معتمدة للترحيل." }, { status: 409 })
    }
    console.error("External submission transfer failed", { id, targetRecordId, targetRecordType, error })
    return NextResponse.json({ error: "تعذر ترحيل المدخل. لم يتم تأكيد اكتمال الترحيل." }, { status: 500 })
  }
}
