import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  const referrals = await prisma.complaintReferral.findMany({
    where: { recipientUserId: user.id, branch: user.branch, operation: { branch: user.branch } },
    orderBy: [{ status: "asc" }, { dueAt: "asc" }, { referredAt: "desc" }],
    select: {
      id: true, operationId: true, referralNumber: true, referredAt: true, dueAt: true,
      referredByName: true, referredTo: true, reason: true, status: true,
      responseSummary: true, decision: true, responseNotes: true, respondedAt: true,
      operation: { select: { operationNumber: true, subject: true, projectNumber: true, projectName: true, branch: true } },
      attachments: { select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true } },
    },
  })
  return NextResponse.json({ referrals: referrals.map((item) => ({
    ...item, referredAt: item.referredAt.toISOString(), dueAt: item.dueAt?.toISOString() ?? null,
    respondedAt: item.respondedAt?.toISOString() ?? null,
    attachments: item.attachments.map((file) => ({ ...file, createdAt: file.createdAt.toISOString() })),
  })) })
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  let body: Record<string, unknown>
  try { body = await request.json() } catch { return NextResponse.json({ error: "صيغة الطلب غير صحيحة." }, { status: 400 }) }
  const referralId = typeof body.referralId === "string" ? body.referralId : ""
  const responseSummary = typeof body.responseSummary === "string" ? body.responseSummary.trim().slice(0, 4000) : ""
  const decision = typeof body.decision === "string" ? body.decision.trim().slice(0, 2000) : ""
  const responseNotes = typeof body.responseNotes === "string" ? body.responseNotes.trim().slice(0, 4000) : ""
  if (!referralId || !responseSummary) return NextResponse.json({ error: "معرف الإحالة ونص الرد مطلوبان." }, { status: 422 })

  const updated = await prisma.$transaction(async (tx) => {
    const referral = await tx.complaintReferral.findFirst({
      where: { id: referralId, recipientUserId: user.id, branch: user.branch, status: "PENDING", operation: { branch: user.branch } },
      select: { id: true, operationId: true, branch: true, referralNumber: true },
    })
    if (!referral) return null
    const claim = await tx.complaintReferral.updateMany({
      where: { id: referral.id, status: "PENDING" },
      data: { responseSummary, decision: decision || null, responseNotes: responseNotes || null, status: "RESPONDED", respondedAt: new Date() },
    })
    if (claim.count !== 1) return null
    const saved = await tx.complaintReferral.findUniqueOrThrow({ where: { id: referral.id } })
    await tx.auditLog.create({ data: {
      operationId: referral.operationId, action: "REFERRAL_RESPONSE_SUBMITTED",
      performedBy: user.name,
      details: JSON.stringify({ referralId, referralNumber: referral.referralNumber, respondentUserId: user.id, branch: referral.branch }),
    } })
    return saved
  })
  if (!updated) return NextResponse.json({ error: "الإحالة غير مسندة إلى حسابك أو سبق الرد عليها أو تغيرت حالتها؛ حدّث الصفحة ثم أعد المحاولة." }, { status: 409 })
  return NextResponse.json({ success: true, respondedAt: updated.respondedAt?.toISOString() ?? null })
}
