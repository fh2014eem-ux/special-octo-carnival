import { timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function GET(request: Request, { params }: { params: Promise<{ submissionNumber: string }> }) {
  const expected = process.env.CHM_PUBLIC_INTAKE_API_KEY
  const supplied = request.headers.get("x-chm-intake-key") || ""
  const a = Buffer.from(supplied), b = Buffer.from(expected || "")
  if (!expected) return NextResponse.json({ error: "خدمة التتبع غير مفعلة." }, { status: 503 })
  if (!supplied || a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "بيانات اعتماد التتبع غير صحيحة." }, { status: 401 })
  const { submissionNumber } = await params
  const item = await prisma.externalSubmission.findUnique({
    where: { submissionNumber },
    select: { submissionNumber: true, module: true, source: true, status: true, receivedAt: true, reviewedAt: true, reviewNote: true, rejectionReason: true },
  })
  if (!item) return NextResponse.json({ error: "رقم الإرسال غير موجود." }, { status: 404 })
  await prisma.auditLog.create({
    data: {
      operationId: item.submissionNumber,
      action: "EXTERNAL_SUBMISSION_TRACKED",
      performedBy: "EXTERNAL_TRACKING_API",
      details: JSON.stringify({ submissionNumber: item.submissionNumber, status: item.status, source: item.source }),
    },
  })
  return NextResponse.json({ item }, { headers: { "Cache-Control": "private, no-store" } })
}
