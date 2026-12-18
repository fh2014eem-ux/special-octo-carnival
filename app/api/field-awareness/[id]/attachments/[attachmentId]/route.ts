import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function allowedBranchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const { id, attachmentId } = await context.params
  try {
    const attachment = await prisma.fieldAwarenessAttachment.findFirst({
      where: {
        id: attachmentId,
        fieldAwareness: {
          id,
          ...(isSystemAdministrator(user) ? {} : { branch: { in: allowedBranchNames(user.branch || "") } }),
        },
      },
      select: {
        fileName: true,
        mimeType: true,
        fileSize: true,
        fileContent: true,
      },
    })
    if (!attachment) {
      return NextResponse.json({ error: "المرفق غير موجود أو لا تملك صلاحية الوصول إليه." }, { status: 404 })
    }

    const safeName = attachment.fileName.replace(/[\\\\r\\n"]/g, "_")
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
  } catch (error) {
    console.error("Field awareness attachment download failed", error)
    return NextResponse.json({ error: "تعذر تحميل المرفق." }, { status: 500 })
  }
}
