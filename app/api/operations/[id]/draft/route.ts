import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser } from "@/lib/server/auth-guard"
import { DATA_ENTRY_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function parseDetails(value: string | null): Record<string, unknown> {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {}
  } catch {
    return {}
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (user.role !== DATA_ENTRY_ROLE || !user.branch) {
    return NextResponse.json({ error: "هذه الشاشة مخصصة لمدخل البيانات المرتبط بالفرع." }, { status: 403 })
  }
  const { id } = await params
  const operation = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], branch: user.branch, createdById: user.id },
    select: {
      id: true, operationNumber: true, applicantName: true, phone: true, gender: true,
      applicantRole: true, defendant: true, subject: true, description: true,
      governorate: true, directorate: true, subDistrict: true, villageOrNeighborhood: true,
      additionalData: true,
    },
  })
  if (!operation) return NextResponse.json({ error: "العملية غير متاحة للتعديل أو لا تتبع حسابك." }, { status: 404 })
  const details = parseDetails(operation.additionalData)
  if (details.workflowStatus !== "RETURNED_TO_ENTRY") {
    return NextResponse.json({ error: "العملية ليست معادة إلى مدخل البيانات للتصحيح." }, { status: 409 })
  }
  return NextResponse.json({
    operation: {
      id: operation.id,
      operationNumber: operation.operationNumber,
      applicantName: operation.applicantName,
      phone: operation.phone,
      gender: operation.gender,
      applicantRole: operation.applicantRole || "",
      defendant: operation.defendant || "",
      subject: operation.subject,
      description: operation.description,
      governorate: operation.governorate || "",
      directorate: operation.directorate || "",
      subDistrict: operation.subDistrict || "",
      villageOrNeighborhood: operation.villageOrNeighborhood || "",
      reviewNote: typeof details.reviewNote === "string" ? details.reviewNote : "",
    },
  }, { headers: { "Cache-Control": "no-store" } })
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (user.role !== DATA_ENTRY_ROLE || !user.branch) {
    return NextResponse.json({ error: "هذا الإجراء مخصص لمدخل البيانات المرتبط بالفرع." }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "صيغة بيانات التصحيح غير صحيحة." }, { status: 400 })
  }

  const { id } = await params
  const existing = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], branch: user.branch, createdById: user.id },
    select: {
      id: true, operationNumber: true, branch: true, createdById: true,
      additionalData: true, updatedAt: true, applicantName: true, phone: true, gender: true,
      applicantRole: true, defendant: true, subject: true, description: true,
      governorate: true, directorate: true, subDistrict: true, villageOrNeighborhood: true,
    },
  })
  if (!existing) {
    return NextResponse.json({ error: "لا يمكن تصحيح هذه العملية؛ يجب أن تكون مسجلة بواسطة حسابك وفي فرعك." }, { status: 404 })
  }

  const details = parseDetails(existing.additionalData)
  if (details.workflowStatus !== "RETURNED_TO_ENTRY") {
    return NextResponse.json({ error: "لا يمكن تعديل العملية إلا بعد إعادتها إليك للتصحيح." }, { status: 409 })
  }

  const applicantName = typeof body.applicantName === "string" ? body.applicantName.trim().slice(0, 200) : existing.applicantName
  const phone = typeof body.phone === "string" ? body.phone.trim() : existing.phone
  const gender = typeof body.gender === "string" ? body.gender.trim() : existing.gender
  const applicantRole = typeof body.applicantRole === "string" ? body.applicantRole.trim().slice(0, 100) : existing.applicantRole
  const defendant = typeof body.defendant === "string" ? body.defendant.trim().slice(0, 300) : existing.defendant
  const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 500) : existing.subject
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 10000) : existing.description
  const governorate = typeof body.governorate === "string" ? body.governorate.trim().slice(0, 100) : existing.governorate || ""
  const directorate = typeof body.directorate === "string" ? body.directorate.trim().slice(0, 150) : existing.directorate || ""
  const subDistrict = typeof body.subDistrict === "string" ? body.subDistrict.trim().slice(0, 150) : existing.subDistrict || ""
  const villageOrNeighborhood = typeof body.villageOrNeighborhood === "string" ? body.villageOrNeighborhood.trim().slice(0, 200) : existing.villageOrNeighborhood || ""

  if (applicantName.length < 2) return NextResponse.json({ error: "اسم مقدم العملية مطلوب." }, { status: 422 })
  if (!/^\d{9}$/.test(phone)) return NextResponse.json({ error: "رقم الهاتف يجب أن يتكون من 9 أرقام." }, { status: 422 })
  if (!["ذكر", "أنثى"].includes(gender)) return NextResponse.json({ error: "يرجى تحديد الجنس." }, { status: 422 })
  if ((applicantRole || "").length < 2) return NextResponse.json({ error: "صفة مقدم العملية مطلوبة." }, { status: 422 })
  if (subject.length < 3) return NextResponse.json({ error: "موضوع العملية مطلوب." }, { status: 422 })
  if (description.length < 10) return NextResponse.json({ error: "ملخص العملية يجب ألا يقل عن 10 أحرف." }, { status: 422 })
  if (!governorate || !directorate || !subDistrict || !villageOrNeighborhood) return NextResponse.json({ error: "بيانات الموقع الأربعة مطلوبة." }, { status: 422 })

  const now = new Date().toISOString()
  const history = Array.isArray(details.reviewHistory) ? details.reviewHistory : []
  const nextDetails = {
    ...details,
    workflowStatus: "PENDING_BRANCH_REVIEW",
    previousReviewNote: typeof details.reviewNote === "string" ? details.reviewNote : "",
    reviewNote: "",
    resubmittedAt: now,
    resubmittedBy: user.id,
    reviewHistory: [...history, {
      action: "RESUBMIT_AFTER_CORRECTION",
      performedBy: user.id,
      performedByName: user.name,
      performedAt: now,
      previousStatus: "RETURNED_TO_ENTRY",
    }].slice(-50),
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.complaintOperation.updateMany({
        where: { id: existing.id, updatedAt: existing.updatedAt, additionalData: existing.additionalData },
        data: {
          applicantName,
          phone,
          gender,
          applicantRole,
          defendant: defendant || null,
          subject,
          description,
          governorate,
          directorate,
          subDistrict,
          villageOrNeighborhood,
          location: [governorate, directorate, subDistrict, villageOrNeighborhood].join(" - "),
          additionalData: JSON.stringify(nextDetails),
        },
      })
      if (claim.count !== 1) throw new Error("CONCURRENT_CHANGE")
      const row = await tx.complaintOperation.findUniqueOrThrow({
        where: { id: existing.id },
        select: { id: true, operationNumber: true, updatedAt: true },
      })
      await tx.auditLog.create({
        data: {
          operationId: row.id,
          action: "RESUBMIT_AFTER_CORRECTION",
          performedBy: `${user.name} (${user.id})`,
          details: JSON.stringify({ operationNumber: row.operationNumber, previousReviewNote: nextDetails.previousReviewNote }),
        },
      })
      return row
    })
    return NextResponse.json({
      success: true,
      operation: {
        id: updated.id,
        operationNo: updated.operationNumber,
        workflowStatus: nextDetails.workflowStatus,
        updatedAt: updated.updatedAt.toISOString(),
      },
    })
  } catch (error) {
    if (error instanceof Error && error.message === "CONCURRENT_CHANGE") {
      return NextResponse.json({ error: "تغيرت العملية أثناء التصحيح؛ حدّث الصفحة ثم أعد المحاولة." }, { status: 409 })
    }
    console.error("Operation correction failed", error)
    return NextResponse.json({ error: "تعذر حفظ التصحيحات وإعادة العملية للمراجعة." }, { status: 500 })
  }
}
