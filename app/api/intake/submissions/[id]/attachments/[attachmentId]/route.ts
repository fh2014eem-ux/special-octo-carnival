import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES, GENERAL_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; attachmentId: string }> }) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && user.role !== GENERAL_ADMIN_ROLE && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }
  const { id, attachmentId } = await params
  const configured = BRANCHES[user.branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === user.branch)
  const branchValues = configured ? [configured.key, configured.name] : [user.branch || ""]
  const attachment = await prisma.externalSubmissionAttachment.findFirst({
    where: {
      id: attachmentId,
      submission: {
        id,
        ...(isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE ? {} : { branch: { in: branchValues } }),
      },
    },
    select: { fileName: true, mimeType: true, fileSize: true, fileContent: true },
  })
  if (!attachment) return NextResponse.json({ error: "المرفق غير موجود أو خارج نطاق صلاحياتك." }, { status: 404 })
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
