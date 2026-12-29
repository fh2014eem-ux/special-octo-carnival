import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  canManageBranchComplaints,
  getAuthenticatedUser,
  isSystemAdministrator,
} from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type RouteContext = { params: Promise<{ id: string; referralId: string }> }

const MAX_FILE_SIZE = 8 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])

export async function POST(request: Request, { params }: RouteContext) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id, referralId } = await params
  const operation = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], ...(isSystemAdministrator(user) ? {} : { branch: user.branch }) },
    select: { id: true, branch: true },
  })
  if (!operation) return NextResponse.json({ error: "العملية غير موجودة أو خارج نطاق فرعك." }, { status: 404 })

  const referral = await prisma.complaintReferral.findFirst({
    where: { id: referralId, operationId: operation.id, ...(isSystemAdministrator(user) ? {} : { branch: user.branch }) },
    select: { id: true, recipientUserId: true, status: true },
  })
  if (!referral) return NextResponse.json({ error: "الإحالة غير موجودة أو خارج نطاق فرعك." }, { status: 404 })
  if (!canManageBranchComplaints(user) && referral.recipientUserId !== user.id) {
    return NextResponse.json({ error: "لا تملك صلاحية إرفاق مستند بهذه الإحالة." }, { status: 403 })
  }
  if (!canManageBranchComplaints(user) && referral.status !== "PENDING") {
    return NextResponse.json({ error: "لا يمكن إضافة مرفق بعد إرسال الرد؛ تواصل مع مسؤول الشكاوى عند الحاجة." }, { status: 409 })
  }
  if (canManageBranchComplaints(user) && referral.status === "APPROVED") {
    return NextResponse.json({ error: "لا يمكن تعديل مرفقات إحالة تم اعتمادها." }, { status: 409 })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: "تعذر قراءة الملف المرفق." }, { status: 400 })
  }
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "يرجى اختيار ملف صالح." }, { status: 422 })
  }
  if (file.size > MAX_FILE_SIZE || !ALLOWED_MIME_TYPES.has(file.type)) {
    return NextResponse.json({ error: "يسمح بملفات PDF وJPG وPNG فقط، وبحجم أقصى 8 ميجابايت." }, { status: 422 })
  }

  const fileBytes = Buffer.from(await file.arrayBuffer())
  const isPdf = fileBytes.subarray(0, 5).toString("ascii") === "%PDF-"
  const isJpeg = fileBytes.length >= 3 && fileBytes[0] === 0xff && fileBytes[1] === 0xd8 && fileBytes[2] === 0xff
  const isPng = fileBytes.length >= 8 && fileBytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  const detectedMimeType = isPdf ? "application/pdf" : isJpeg ? "image/jpeg" : isPng ? "image/png" : null
  if (!detectedMimeType || detectedMimeType !== file.type) {
    return NextResponse.json({ error: "محتوى الملف لا يطابق نوعه المسموح." }, { status: 422 })
  }

  const attachment = await prisma.$transaction(async (tx) => {
    const row = await tx.complaintOperationAttachment.create({
      data: {
        operationId: operation.id,
        referralId: referral.id,
        stage: "REFERRAL",
        fileName: file.name.slice(0, 255),
        mimeType: detectedMimeType,
        fileSize: fileBytes.length,
        fileContent: fileBytes,
      },
      select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true },
    })
    await tx.auditLog.create({
      data: {
        operationId: operation.id,
        action: "REFERRAL_ATTACHMENT_ADDED",
        performedBy: user.name,
        details: JSON.stringify({
          referralId: referral.id,
          attachmentId: row.id,
          fileName: row.fileName,
          fileSize: row.fileSize,
          branch: operation.branch,
        }),
      },
    })
    return row
  })

  return NextResponse.json({
    success: true,
    attachment: { ...attachment, createdAt: attachment.createdAt.toISOString() },
  }, { status: 201 })
}
