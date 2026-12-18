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
  if (!canManageBranchComplaints(user)) {
    return NextResponse.json({ error: "لا تملك صلاحية إرفاق مستند بالإحالة." }, { status: 403 })
  }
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
    select: { id: true },
  })
  if (!referral) return NextResponse.json({ error: "الإحالة غير موجودة أو خارج نطاق فرعك." }, { status: 404 })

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

  const attachment = await prisma.$transaction(async (tx) => {
    const row = await tx.complaintOperationAttachment.create({
      data: {
        operationId: operation.id,
        referralId: referral.id,
        stage: "REFERRAL",
        fileName: file.name.slice(0, 255),
        mimeType: file.type,
        fileSize: file.size,
        fileContent: Buffer.from(await file.arrayBuffer()),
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
