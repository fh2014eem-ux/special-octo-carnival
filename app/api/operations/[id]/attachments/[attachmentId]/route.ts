import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { canManageBranchComplaints, getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id, attachmentId } = await params
  const attachment = await prisma.complaintOperationAttachment.findFirst({
    where: {
      id: attachmentId,
      operation: {
        OR: [{ id }, { operationNumber: id }],
        ...(isSystemAdministrator(user) ? {} : { branch: user.branch }),
      },
    },
    select: {
      fileName: true,
      mimeType: true,
      fileSize: true,
      fileContent: true,
      referral: { select: { recipientUserId: true } },
    },
  })

  if (!attachment) {
    return NextResponse.json({ error: "المرفق غير موجود أو لا تملك صلاحية الوصول إليه." }, { status: 404 })
  }
  if (attachment.referral && !canManageBranchComplaints(user) && attachment.referral.recipientUserId !== user.id) {
    return NextResponse.json({ error: "لا تملك صلاحية الوصول إلى مرفق هذه الإحالة." }, { status: 403 })
  }

  const safeName = attachment.fileName.replace(/[\\r\\n"]/g, "_")
  return new NextResponse(new Uint8Array(attachment.fileContent), {
    status: 200,
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Length": String(attachment.fileSize),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
