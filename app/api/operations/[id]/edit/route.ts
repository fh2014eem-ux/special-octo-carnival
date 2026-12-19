import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser } from "@/lib/server/auth-guard"
import { DATA_ENTRY_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function readDetails(value: string | null): Record<string, unknown> {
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

async function findEditableOperation(id: string, userId: string, branch: string) {
  const operation = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], branch, createdById: userId },
    select: {
      id: true, operationNumber: true, branch: true, createdById: true,
      applicantName: true, gender: true, phone: true, applicantRole: true,
      governorate: true, directorate: true, subDistrict: true,
      villageOrNeighborhood: true, subject: true, description: true,
      additionalData: true,
    },
  })
  if (!operation) return null
  const details = readDetails(operation.additionalData)
  if (details.workflowStatus !== "RETURNED_TO_ENTRY") return null
  return { operation, details }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (user.role !== DATA_ENTRY_ROLE || !user.branch) {
    return NextResponse.json({ error: "هذه الشاشة مخصصة لمدخل البيانات في الفرع." }, { status: 403 })
  }
  const { id } = await params
  const found = await findEditableOperation(id, user.id, user.branch)
  if (!found) return NextResponse.json({ error: "العملية غير متاحة للتعديل أو لا تتبع حسابك." }, { status: 404 })
  const { operation, details } = found
  return NextResponse.json({
    operation: {
      id: operation.id,
      operationNumber: operation.operationNumber,
      applicantName: operation.applicantName,
      gender: operation.gender,
      phone: operation.phone,
      applicantRole: operation.applicantRole || "",
      governorate: operation.governorate || "",
      directorate: operation.directorate || "",
      subDistrict: operation.subDistrict || "",
      villageOrNeighborhood: operation.villageOrNeighborhood || "",
      subject: operation.subject,
      description: operation.description,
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
    return NextResponse.json({ error: "هذه العملية مخصصة لمدخل البيانات في الفرع." }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid")
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "بيانات التعديل غير صحيحة." }, { status: 400 })
  }

  const value = (key: string, max: number) => typeof body[key] === "string" ? (body[key] as string).trim().slice(0, max) : ""
  const applicantName = value("applicantName", 200)
  const gender = value("gender", 40)
  const phone = value("phone", 9)
  const applicantRole = value("applicantRole", 100)
  const governorate = value("governorate", 100)
  const directorate = value("directorate", 150)
  const subDistrict = value("subDistrict", 150)
  const village = value("villageOrNeighborhood", 200)
  const subject = value("subject", 500)
  const description = value("description", 10000)

  const errors: string[] = []
  if (applicantName.length < 2) errors.push("اسم مقدم العملية مطلوب.")
  if (!gender) errors.push("الجنس مطلوب.")
  if (!/^\d{9}$/.test(phone)) errors.push("رقم الهاتف يجب أن يتكون من 9 أرقام.")
  if (!applicantRole) errors.push("صفة مقدم العملية مطلوبة.")
  if (!governorate || !directorate || !subDistrict || !village) errors.push("بيانات الموقع الأربعة مطلوبة.")
  if (subject.length < 3) errors.push("موضوع العملية مطلوب.")
  if (description.length < 10) errors.push("وصف العملية مطلوب.")
  if (errors.length) return NextResponse.json({ error: errors.join(" ") }, { status: 422 })

  const { id } = await params
  try {
    const result = await prisma.$transaction(async (tx) => {
      const found = await tx.complaintOperation.findFirst({
        where: { OR: [{ id }, { operationNumber: id }], branch: user.branch, createdById: user.id },
        select: { id: true, operationNumber: true, additionalData: true },
      })
      if (!found) return { error: "العملية غير متاحة للتعديل أو لا تتبع حسابك.", status: 404 as const }
      const details = readDetails(found.additionalData)
      if (details.workflowStatus !== "RETURNED_TO_ENTRY") {
        return { error: "لا يمكن تعديل العملية إلا بعد إعادتها إليك من مسؤول الشكاوى.", status: 409 as const }
      }
      const updatedDetails = {
        ...details,
        workflowStatus: "PENDING_BRANCH_REVIEW",
        lastReviewNote: typeof details.reviewNote === "string" ? details.reviewNote : null,
        reviewNote: null,
        resubmittedBy: user.id,
        resubmittedAt: new Date().toISOString(),
      }
      await tx.complaintOperation.update({
        where: { id: found.id },
        data: {
          applicantName, gender, phone, applicantRole,
          governorate, directorate, subDistrict, villageOrNeighborhood: village,
          location: [governorate, directorate, subDistrict, village].join(" - "),
          subject, description,
          additionalData: JSON.stringify(updatedDetails),
        },
      })
      await tx.auditLog.create({
        data: {
          operationId: found.id,
          action: "DATA_ENTRY_CORRECTION_RESUBMITTED",
          performedBy: user.name || user.username || user.id,
          details: "تم تصحيح البيانات وإعادة إرسال العملية إلى مسؤول الشكاوى للمراجعة.",
        },
      })
      return { operationNumber: found.operationNumber, workflowStatus: "PENDING_BRANCH_REVIEW" }
    })
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json({ result })
  } catch (error) {
    console.error("Returned operation correction failed", error)
    return NextResponse.json({ error: "تعذر حفظ التصحيح. لم يتم تأكيد التعديل." }, { status: 500 })
  }
}
