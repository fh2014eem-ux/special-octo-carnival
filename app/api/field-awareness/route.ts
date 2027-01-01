import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function textValue(value: unknown, max = 5000) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function branchConfig(branch: string) {
  return BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
}

function countValue(value: unknown) {
  const number = Number(value)
  return Number.isInteger(number) && number >= 0 && number <= 1000000 ? number : 0
}

function projectDataText(data: unknown, keys: string[]) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return ""
  const record = data as Record<string, unknown>
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return ""
}

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  try {
    const branch = user.branch || "الإدارة العامة"
    const configured = branchConfig(branch)
    const records = await prisma.fieldAwareness.findMany({
      where: isSystemAdministrator(user) ? {} : { branch: { in: configured ? [configured.key, configured.name] : [branch] } },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true, projectNumber: true, projectName: true, governorate: true,
        directorate: true, awarenessType: true, activityDate: true,
        totalBeneficiaries: true, status: true, branch: true, createdAt: true,
        details: true,
        files: { select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true } },
        boxes: { select: { id: true, boxNumber: true, installLocation: true, installDate: true, reasonForPlace: true, chosenBy: true, status: true, boxCount: true }, orderBy: { sourceBoxIndex: "asc" } },
      },
    })
    const items = records.map(record => {
      const detail = record.details && typeof record.details === "object" && !Array.isArray(record.details)
        ? record.details as unknown as Record<string, unknown> : {}
      const attachmentSections = Array.isArray(detail.attachmentSections)
        ? detail.attachmentSections as Array<{ attachmentId: string; section: string }> : []
      const { details: _details, ...item } = record
      return { ...item, files: record.files.map(file => ({
        ...file,
        section: attachmentSections.find(entry => entry.attachmentId === file.id)?.section || "report",
      })) }
    })
    return NextResponse.json({ items })
  } catch (error) {
    console.error("Field awareness listing failed", error)
    return NextResponse.json({ error: "تعذر جلب تقارير التوعية." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })

  const allowedRoles = [DATA_ENTRY_ROLE, COMPLAINTS_MANAGER_ROLE, SYSTEM_ADMIN_ROLE]
  if (!user.role || !allowedRoles.includes(user.role as (typeof allowedRoles)[number])) {
    return NextResponse.json({ error: "لا تملك صلاحية تسجيل تقارير التوعية." }, { status: 403 })
  }

  const branch = user.branch || (isSystemAdministrator(user) ? "الإدارة العامة" : "")
  if (!branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  let payload: Record<string, unknown>
  let uploadedFiles: Array<{ fileName: string; mimeType: string; fileSize: number; fileContent: Uint8Array<ArrayBuffer>; section: "team" | "report" }> = []
  try {
    const formData = await request.formData()
    const rawPayload = formData.get("payload")
    if (typeof rawPayload !== "string") throw new Error("missing payload")
    const parsed: unknown = JSON.parse(rawPayload)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid payload")
    payload = parsed as Record<string, unknown>
    const files = formData.getAll("attachments").filter((entry): entry is File => entry instanceof File && entry.size > 0)
    const rawSections = formData.getAll("attachmentSections")
    if (rawSections.length !== 0 && rawSections.length !== files.length) throw new Error("attachment section mismatch")
    if (files.length > 8) return NextResponse.json({ error: "الحد الأقصى للمرفقات هو 8 ملفات." }, { status: 413 })
    let totalBytes = 0
    for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
      const file = files[fileIndex]
      const sectionValue = rawSections[fileIndex]
      const section = sectionValue === undefined || sectionValue === "report" ? "report" : sectionValue === "team" ? "team" : null
      if (!section) throw new Error("invalid attachment section")
      if (section === "team" && !["image/jpeg", "image/png"].includes(file.type)) {
        return NextResponse.json({ error: "مرفقات مرحلة اللجنة وفريق المشروع يجب أن تكون صور JPG أو PNG." }, { status: 415 })
      }
      if (file.size > 4 * 1024 * 1024) return NextResponse.json({ error: "حجم الملف الواحد يجب ألا يتجاوز 4 ميجابايت." }, { status: 413 })
      totalBytes += file.size
      if (totalBytes > 4 * 1024 * 1024) return NextResponse.json({ error: "إجمالي أحجام المرفقات يجب ألا يتجاوز 4 ميجابايت." }, { status: 413 })
      const bytes = Buffer.from(await file.arrayBuffer())
      const isPdf = file.type === "application/pdf" && bytes.subarray(0, 5).toString("ascii") === "%PDF-"
      const isJpeg = file.type === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      const isPng = file.type === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      if (!isPdf && !isJpeg && !isPng) return NextResponse.json({ error: "نوع ملف غير مدعوم أو لا يطابق محتوى الملف. المسموح: PDF وJPG وPNG." }, { status: 415 })
      const fileName = file.name.replace(/[\\/\r\n\0]/g, "_").slice(0, 180) || "attachment"
      const fileContent = new Uint8Array(bytes.length)
      fileContent.set(bytes)
      uploadedFiles.push({ fileName, mimeType: isPdf ? "application/pdf" : isJpeg ? "image/jpeg" : "image/png", fileSize: bytes.length, fileContent, section })
    }
  } catch {
    return NextResponse.json({ error: "بيانات التقرير أو المرفقات غير مكتملة أو بصيغة غير صحيحة." }, { status: 400 })
  }

  const projectNumber = textValue(payload.searchNo, 100)
  const activityDate = textValue(payload.awarenessDate, 30)
  const activityGoal = textValue(payload.activityObjective, 3000)
  const topic = textValue(payload.activitySubject, 1000)
  const project = projectNumber ? await prisma.chmReferenceProject.findUnique({
    where: { projectNumber },
    select: { projectNumber: true, projectName: true, branch: true, data: true, active: true },
  }) : null

  if (!project || !project.active) {
    return NextResponse.json({ error: "يجب اختيار مشروع نشط ومعتمد من السجل المركزي." }, { status: 422 })
  }

  const configured = branchConfig(branch)
  const allowedBranches = configured ? [branch, configured.key, configured.name, ""] : [branch, ""]
  if (!isSystemAdministrator(user) && !allowedBranches.includes(project.branch)) {
    return NextResponse.json({ error: "المشروع المحدد لا يتبع نطاق فرعك." }, { status: 403 })
  }

  const requestKey = textValue(payload.requestKey, 100)
  if (!requestKey) {
    return NextResponse.json({ error: "مفتاح الطلب مطلوب لضمان عدم تكرار الحفظ." }, { status: 422 })
  }

  const existing = await prisma.fieldAwareness.findUnique({
    where: { requestKey },
    select: { id: true, projectNumber: true, projectName: true, status: true, branch: true, createdAt: true },
  })
  if (existing) {
    if (existing.projectNumber !== projectNumber || (!isSystemAdministrator(user) && !allowedBranches.includes(existing.branch))) {
      return NextResponse.json({ error: "مفتاح الطلب مستخدم مسبقاً لسجل آخر." }, { status: 409 })
    }
    return NextResponse.json({ message: "هذا التقرير محفوظ مسبقاً.", item: existing, duplicate: true }, { status: 200 })
  }

  const hasBox = payload.hasBox === "نعم"
  const rawBoxes = Array.isArray(payload.boxes) ? payload.boxes : []
  const normalizedBoxes = hasBox
    ? (rawBoxes.length
      ? rawBoxes.slice(0, 100).map((entry, index) => {
          const item = entry && typeof entry === "object" && !Array.isArray(entry) ? entry as Record<string, unknown> : {}
          return {
            boxNumber: textValue(item.boxNumber, 100),
            installDate: textValue(item.installDate, 30) || activityDate,
            location: textValue(item.location, 500) || textValue(payload.awarenessPlace, 500),
            reason: textValue(item.reason, 1000),
            chosenBy: textValue(item.chosenBy, 200),
            boxCount: 1,
            index,
          }
        })
      : (countValue(payload.boxCount) > 0 ? [{
          boxNumber: textValue(payload.boxNumber, 100),
          installDate: textValue(payload.boxHangDate, 30) || activityDate,
          location: textValue(payload.boxLocation, 500) || textValue(payload.awarenessPlace, 500),
          reason: textValue(payload.boxChoiceReason, 1000),
          chosenBy: textValue(payload.boxChooserName, 200),
          boxCount: countValue(payload.boxCount),
          index: 0,
        }] : []))
    : []
  if (hasBox && (normalizedBoxes.length < 1 || rawBoxes.length > 100)) {
    return NextResponse.json({ error: "أضف بيانات صندوق واحد على الأقل، وبحد أقصى 100 صندوق في التقرير." }, { status: 422 })
  }
  if (hasBox && normalizedBoxes.some(box => !box.location || !/^\d{4}-\d{2}-\d{2}$/.test(box.installDate))) {
    return NextResponse.json({ error: "يجب تحديد موقع وتاريخ تعليق صحيح لكل صندوق." }, { status: 422 })
  }
  const suppliedNumbers = normalizedBoxes.map(box => box.boxNumber.toLocaleLowerCase()).filter(Boolean)
  if (new Set(suppliedNumbers).size !== suppliedNumbers.length) {
    return NextResponse.json({ error: "لا يجوز تكرار رقم الصندوق داخل تقرير التوعية نفسه." }, { status: 422 })
  }
  const requestedBoxCount = rawBoxes.length ? normalizedBoxes.length : (hasBox ? countValue(payload.boxCount) : 0)

  if (!/^\d{4}-\d{2}-\d{2}$/.test(activityDate) || Number.isNaN(Date.parse(activityDate))) {
    return NextResponse.json({ error: "تاريخ تنفيذ التوعية غير صحيح." }, { status: 422 })
  }

  const sessions = Array.isArray(payload.repeatedSessions) ? payload.repeatedSessions : []
  const invalidSessionCount = sessions.some(session => {
    const item = session && typeof session === "object" ? session as Record<string, unknown> : {}
    return ["males", "females"].some(key => {
      const raw = item[key]
      if (raw === "" || raw === null || raw === undefined) return false
      const value = Number(raw)
      return !Number.isInteger(value) || value < 0 || value > 1000000
    })
  })
  if (invalidSessionCount) {
    return NextResponse.json({ error: "يجب أن يكون عدد الذكور وعدد الإناث أعداداً صحيحة غير سالبة، وألا يتجاوز كل حقل مليوناً." }, { status: 422 })
  }
  const sessionTotals = sessions.reduce((totals, session) => {
    const item = session && typeof session === "object" ? session as Record<string, unknown> : {}
    totals.men += countValue(item.males)
    totals.women += countValue(item.females)
    return totals
  }, { men: 0, women: 0 })
  const menCount = sessionTotals.men
  const womenCount = sessionTotals.women
  const totalBeneficiaries = menCount + womenCount
  const direct = countValue(payload.directBeneficiaries)
  const indirect = countValue(payload.indirectBeneficiaries)
  const details = {
    ...payload,
    awarenessExecuter: textValue(payload.awarenessExecuter, 200),
    awarenessPlace: textValue(payload.awarenessPlace, 500),
    awarenessDescription: textValue(payload.awarenessDescription, 10000),
    projectTeam: Array.isArray(payload.projectTeam) ? payload.projectTeam : [],
    presentMembers: Array.isArray(payload.presentMembers) ? payload.presentMembers : [],
    absentMembers: Array.isArray(payload.absentMembers) ? payload.absentMembers : [],
    repeatedSessions: sessions,
    submittedBy: { id: user.id, name: user.name, role: user.role },
  }

  try {
    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.fieldAwareness.create({
      data: {
        projectNumber: project.projectNumber,
        projectName: project.projectName,
        sector: projectDataText(project.data, ["sector", "sectorMain", "القطاع", "القطاع الرئيسي"]).slice(0, 200),
        governorate: textValue(payload.governorate, 100),
        directorate: textValue(payload.directorate, 150),
        awarenessType: payload.awarenessMode === "تكرار" ? "التوعية المتكررة" : "التوعية الأساسية",
        projectCategory: textValue(payload.projectType, 100),
        activityDate,
        location: textValue(payload.awarenessPlace, 500),
        targetAudience: textValue(payload.brochuresTarget, 1000),
        activityGoal,
        topic,
        duration: textValue(payload.activityDuration, 100),
        totalBeneficiaries,
        menCount,
        womenCount,
        directBeneficiaries: direct,
        indirectBeneficiaries: indirect,
        description: textValue(payload.awarenessDescription, 10000),
        attachments: uploadedFiles.length ? uploadedFiles.map(file => file.fileName).join(", ") : null,
        status: "مسجل",
        branch,
        details: details as never,
        hasBox: payload.hasBox === "نعم",
        boxCount: requestedBoxCount,
        requestKey,
      },
        select: { id: true, projectNumber: true, projectName: true, status: true, createdAt: true },
      })
      if (uploadedFiles.length) {
        const attachmentSections: Array<{ attachmentId: string; section: "team" | "report" }> = []
        for (const file of uploadedFiles) {
          const attachment = await tx.fieldAwarenessAttachment.create({
            data: {
              fieldAwarenessId: created.id,
              fileName: file.fileName,
              mimeType: file.mimeType,
              fileSize: file.fileSize,
              fileContent: file.fileContent,
            },
            select: { id: true },
          })
          attachmentSections.push({ attachmentId: attachment.id, section: file.section })
        }
        await tx.fieldAwareness.update({
          where: { id: created.id },
          data: { details: { ...details, attachmentSections } as never },
        })
      }
      if (hasBox) {
        for (const box of normalizedBoxes) {
          await tx.fieldBox.create({
            data: {
              boxNumber: box.boxNumber || `AWR-${created.id.slice(0, 8).toUpperCase()}-${String(box.index + 1).padStart(2, "0")}`,
              projectNumber: project.projectNumber,
              projectName: project.projectName,
              installLocation: box.location,
              installDate: box.installDate,
              reasonForPlace: box.reason,
              chosenBy: box.chosenBy,
              branch,
              boxCount: box.boxCount,
              sourceType: "AWARENESS",
              sourceAwarenessId: created.id,
              sourceBoxIndex: box.index,
              sourceBoxKey: `${requestKey}:${box.index}`,
              projectSector: projectDataText(project.data, ["sector", "sectorMain", "القطاع", "القطاع الرئيسي"]).slice(0, 200),
              projectUnit: projectDataText(project.data, ["unit", "الوحدة", "الوحده"]).slice(0, 200),
              funder: projectDataText(project.data, ["funder", "الممول"]).slice(0, 200),
            },
          })
        }
        await tx.auditLog.create({
          data: {
            operationId: created.id,
            action: "FIELD_BOXES_CREATED_FROM_AWARENESS",
            performedBy: user.id,
            details: JSON.stringify({
              projectNumber: created.projectNumber,
              boxCount: normalizedBoxes.length,
              boxes: normalizedBoxes.map(box => ({ boxNumber: box.boxNumber || null, location: box.location, installDate: box.installDate })),
            }),
          },
        })
      }

      await tx.auditLog.create({
        data: {
          operationId: created.id,
          action: "FIELD_AWARENESS_CREATED",
          performedBy: user.id,
          details: JSON.stringify({ projectNumber: created.projectNumber, awarenessType: textValue(payload.awarenessMode, 40) }),
        },
      })
      return created
    })
    return NextResponse.json({ message: "تم حفظ تقرير التوعية في قاعدة البيانات.", item: record }, { status: 201 })
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      const duplicate = await prisma.fieldAwareness.findUnique({
        where: { requestKey },
        select: { id: true, projectNumber: true, projectName: true, status: true, branch: true, createdAt: true },
      })
      if (duplicate && duplicate.projectNumber === projectNumber && (isSystemAdministrator(user) || allowedBranches.includes(duplicate.branch))) {
        return NextResponse.json({ message: "هذا التقرير محفوظ مسبقاً.", item: duplicate, duplicate: true }, { status: 200 })
      }
      return NextResponse.json({ error: "رقم الصندوق أو مفتاح الطلب مسجل مسبقاً." }, { status: 409 })
    }
    console.error("Field awareness create failed", error)
    return NextResponse.json({ error: "تعذر حفظ تقرير التوعية في قاعدة البيانات." }, { status: 500 })
  }
}
