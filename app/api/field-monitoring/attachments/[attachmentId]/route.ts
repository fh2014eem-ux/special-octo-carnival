import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

export async function GET(_request: Request, context: { params: Promise<{ attachmentId: string }> }) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })

  const { attachmentId } = await context.params
  if (!attachmentId || attachmentId.length > 100) return NextResponse.json({ error: "معرف المرفق غير صحيح." }, { status: 400 })

  try {
    const attachment = await prisma.fieldMonitoringAttachment.findUnique({
      where: { id: attachmentId },
      select: {
        id: true, fileName: true, mimeType: true, fileContent: true,
        visit: { select: { branch: true } },
      },
    })
    if (!attachment) return NextResponse.json({ error: "المرفق غير موجود." }, { status: 404 })
    if (!isSystemAdministrator(user) && !branchNames(user.branch || "").includes(attachment.visit.branch)) {
      return NextResponse.json({ error: "لا تملك صلاحية الوصول إلى هذا المرفق." }, { status: 403 })
    }
    const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"])
    if (!allowedTypes.has(attachment.mimeType)) return NextResponse.json({ error: "نوع الملف غير مسموح بعرضه." }, { status: 415 })

    const safeName = attachment.fileName.replace(/[\\r\\n"]/g, "_")
    return new Response(new Uint8Array(attachment.fileContent), {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(attachment.fileContent.byteLength),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(safeName)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    })
  } catch (error) {
    console.error("Field monitoring attachment retrieval failed", error)
    return NextResponse.json({ error: "تعذر استرجاع المرفق." }, { status: 500 })
  }
}
