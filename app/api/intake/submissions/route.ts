import { randomUUID, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { BRANCHES, COMPLAINTS_MANAGER_ROLE, DATA_ENTRY_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MODULES = new Set(["OPERATIONS", "FIELD_ADMINISTRATION", "AWARENESS_REPORT", "BOX_OPENING_MINUTES", "MONITORING", "INVENTORY"])
const SOURCES = new Set(["WASIL", "GOOGLE_FORMS", "PUBLIC_WEBSITE", "TEAM", "OTHER"])
const MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"])
const MAX_FILE_SIZE = 4 * 1024 * 1024
const MAX_TOTAL_SIZE = 4 * 1024 * 1024
const MAX_FILES = 5

function sameSecret(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function branchNames(branch: string) {
  const item = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(value => value.name === branch)
  return item ? [item.key, item.name] : [branch]
}

function canReview(user: { role?: string }) {
  return [COMPLAINTS_MANAGER_ROLE, GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(user.role as never)
}

export async function POST(request: Request) {
  const intakeChannel = request.headers.get("x-chm-intake-channel") === "TEAM" ? "TEAM" : "PUBLIC"
  const configuredKey = intakeChannel === "TEAM" ? process.env.CHM_TEAM_SUBMISSION_API_KEY : process.env.CHM_PUBLIC_INTAKE_API_KEY
  if (!configuredKey) return NextResponse.json({ error: "مفتاح قناة الاستقبال غير مهيأ في هذه البيئة." }, { status: 503 })
  const suppliedKey = intakeChannel === "TEAM" ? (request.headers.get("x-chm-team-key") || "") : (request.headers.get("x-chm-intake-key") || "")
  if (!suppliedKey || !sameSecret(suppliedKey, configuredKey)) {
    return NextResponse.json({ error: "بيانات اعتماد قناة الاستقبال غير صحيحة." }, { status: 401 })
  }

  let form: FormData
  let payload: Record<string, unknown>
  try {
    form = await request.formData()
    const raw = form.get("payload")
    if (typeof raw !== "string") throw new Error("payload missing")
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("payload invalid")
    payload = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "بيانات الإرسال غير مكتملة أو غير صحيحة." }, { status: 400 })
  }

  const module = typeof payload.module === "string" ? payload.module.trim() : ""
  const source = typeof payload.source === "string" ? payload.source.trim() : ""
  const requestedBranch = typeof payload.branch === "string" ? payload.branch.trim() : ""
  const governorate = typeof (payload.governorate ?? payload.province) === "string" ? String(payload.governorate ?? payload.province).trim() : ""
  const derivedBranch = governorate
    ? Object.values(BRANCHES).find(item => item.key !== "General" && item.provinces.includes(governorate))
    : undefined
  // Public website submissions are routed by the authoritative governorate-to-branch map,
  // never by a branch value supplied by an anonymous browser.
  const branch = intakeChannel === "PUBLIC" && derivedBranch ? derivedBranch.key : requestedBranch
  const sourceReference = typeof payload.sourceReference === "string" ? payload.sourceReference.trim().slice(0, 200) : ""
  const idempotencyKey = (request.headers.get("idempotency-key") || (typeof payload.idempotencyKey === "string" ? payload.idempotencyKey : "")).trim().slice(0, 200)
  const knownBranch = Object.values(BRANCHES).some(item => item.key === branch || item.name === branch)
  if (intakeChannel === "PUBLIC" && module === "OPERATIONS" && source === "PUBLIC_WEBSITE" && !derivedBranch) {
    return NextResponse.json({ error: "تعذر تحديد فرع الاستقبال من المحافظة المحددة." }, { status: 422 })
  }
  if (!MODULES.has(module) || !SOURCES.has(source) || !branch || !knownBranch || (intakeChannel === "TEAM" && source !== "TEAM") || (intakeChannel === "PUBLIC" && source === "TEAM")) {
    return NextResponse.json({ error: "يجب تحديد محور وقناة وفرع معتمد." }, { status: 422 })
  }
  if (!idempotencyKey) return NextResponse.json({ error: "مفتاح منع التكرار مطلوب." }, { status: 422 })

  const files = form.getAll("attachments").filter((item): item is File => item instanceof File && item.size > 0)
  const totalSize = files.reduce((sum, file) => sum + file.size, 0)
  if (files.length > MAX_FILES || totalSize > MAX_TOTAL_SIZE || files.some(file => file.size > MAX_FILE_SIZE || !MIME_TYPES.has(file.type))) {
    return NextResponse.json({ error: "المرفقات: حتى 5 ملفات PDF أو JPG أو PNG، بحد 4 ميجابايت للملف ولإجمالي الإرسال." }, { status: 422 })
  }

  for (const file of files) {
    const signature = Buffer.from(await file.slice(0, 8).arrayBuffer())
    const validPdf = file.type === "application/pdf" && signature.subarray(0, 5).toString("ascii") === "%PDF-"
    const validJpeg = file.type === "image/jpeg" && signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
    const validPng = file.type === "image/png" && signature.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    if (!validPdf && !validJpeg && !validPng) return NextResponse.json({ error: "نوع المرفق لا يطابق محتواه الفعلي." }, { status: 415 })
  }

  try {
    const existing = await prisma.externalSubmission.findUnique({ where: { idempotencyKey }, select: { id: true, submissionNumber: true, status: true } })
    if (existing) return NextResponse.json({ item: existing, duplicate: true }, { status: 200 })

    const id = randomUUID()
    const submissionNumber = `IN-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`
    const item = await prisma.$transaction(async tx => {
      const created = await tx.externalSubmission.create({
        data: {
          id, submissionNumber, module, source, sourceReference: sourceReference || null,
          idempotencyKey, branch, status: "RECEIVED", payload: payload as never,
          attachments: files.length ? { create: await Promise.all(files.map(async file => ({
            fileName: file.name.replace(/[/\\\r\n\0]/g, "_").slice(0, 180) || "attachment",
            mimeType: file.type, fileSize: file.size, fileContent: Buffer.from(await file.arrayBuffer()),
          }))) } : undefined,
        },
        select: { id: true, submissionNumber: true, module: true, source: true, branch: true, status: true, receivedAt: true },
      })
      await tx.auditLog.create({ data: {
        operationId: created.id, action: "EXTERNAL_SUBMISSION_RECEIVED", performedBy: source,
        details: JSON.stringify({ module, source, branch, attachmentCount: files.length, sourceReference: sourceReference || null }),
      } })
      return created
    })
    return NextResponse.json({ item }, { status: 201 })
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : null
    if (code === "P2002") {
      const duplicate = await prisma.externalSubmission.findUnique({ where: { idempotencyKey }, select: { id: true, submissionNumber: true, status: true } })
      if (duplicate) return NextResponse.json({ item: duplicate, duplicate: true }, { status: 200 })
    }
    console.error("External submission intake failed", error)
    return NextResponse.json({ error: "تعذر تسجيل المدخل في صندوق الاستقبال." }, { status: 500 })
  }
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!canReview(user) && user.role !== DATA_ENTRY_ROLE) return NextResponse.json({ error: "لا تملك صلاحية استقبال المدخلات الخارجية." }, { status: 403 })
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  const params = new URL(request.url).searchParams
  const module = params.get("module") || undefined
  const requestedModules = (params.get("modules") || "").split(",").map(value => value.trim()).filter(Boolean)
  const status = params.get("status") || "RECEIVED"
  if ((module && !MODULES.has(module)) || requestedModules.some(value => !MODULES.has(value)) || (module && requestedModules.length > 0)) {
    return NextResponse.json({ error: "المحور غير صحيح." }, { status: 422 })
  }
  const where = {
    ...(module ? { module } : requestedModules.length > 0 ? { module: { in: requestedModules } } : {}),
    ...(status === "ALL" ? {} : { status }),
    ...(isSystemAdministrator(user) || user.role === GENERAL_ADMIN_ROLE ? {} : { branch: { in: branchNames(user.branch || "") } }),
  }
  try {
    const items = await prisma.externalSubmission.findMany({
      where, orderBy: { receivedAt: "desc" }, take: 200,
      select: {
        id: true, submissionNumber: true, module: true, source: true, sourceReference: true,
        branch: true, status: true, payload: true, receivedAt: true, reviewedAt: true,
        reviewedByName: true, reviewNote: true, rejectionReason: true, targetRecordId: true, targetRecordType: true,
        attachments: { select: { id: true, fileName: true, mimeType: true, fileSize: true, createdAt: true } },
      },
    })
    return NextResponse.json({ items, canReview: canReview(user) })
  } catch (error) {
    console.error("External submissions listing failed", error)
    return NextResponse.json({ error: "تعذر تحميل صندوق الاستقبال." }, { status: 500 })
  }
}
