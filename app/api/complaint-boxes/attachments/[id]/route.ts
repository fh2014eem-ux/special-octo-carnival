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

function fileResponse(file: { fileName: string; mimeType: string; fileContent: Uint8Array }) {
  const filename = encodeURIComponent(file.fileName)
  return new NextResponse(new Uint8Array(file.fileContent), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `inline; filename*=UTF-8''${filename}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }
  const { id } = await context.params
  try {
    const boxAttachment = await prisma.fieldBoxAttachment.findUnique({
      where: { id },
      select: { fileName: true, mimeType: true, fileContent: true, box: { select: { branch: true } } },
    })
    if (boxAttachment) {
      if (!isSystemAdministrator(user) && !branchNames(user.branch || "").includes(boxAttachment.box.branch)) {
        return NextResponse.json({ error: "لا تملك صلاحية الوصول إلى هذا المرفق." }, { status: 403 })
      }
      return fileResponse(boxAttachment)
    }

    const minuteAttachment = await prisma.boxOpeningMinuteAttachment.findUnique({
      where: { id },
      select: { fileName: true, mimeType: true, fileContent: true, minute: { select: { branch: true } } },
    })
    if (!minuteAttachment) return NextResponse.json({ error: "المرفق غير موجود." }, { status: 404 })
    if (!isSystemAdministrator(user) && !branchNames(user.branch || "").includes(minuteAttachment.minute.branch)) {
      return NextResponse.json({ error: "لا تملك صلاحية الوصول إلى هذا المرفق." }, { status: 403 })
    }
    return fileResponse(minuteAttachment)
  } catch (error) {
    console.error("Complaint box attachment download failed", error)
    return NextResponse.json({ error: "تعذر تحميل المرفق." }, { status: 500 })
  }
}
