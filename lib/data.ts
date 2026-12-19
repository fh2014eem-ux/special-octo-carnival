// طبقة البيانات الموحدة لواجهات API.
// مصدر الشكاوى/العمليات الدائم هو ComplaintOperation في PostgreSQL.
// مخزن الذاكرة مخصص للتطوير والاختبار فقط، ولا يُستخدم بصمت في Production.
import { randomUUID } from "node:crypto"
import type {
  Complaint,
  ComplaintPriority,
  ComplaintStatus,
  ReportSummary,
  User,
} from "./types"
import { PRIORITY_ORDER, STATUS_ORDER } from "./types"
import { memoryStore } from "./memory-store"

export const usingDatabase =
  Boolean(process.env.DATABASE_URL) && process.env.USE_MOCK_DATA !== "true"

function useMemoryStore() {
  if (usingDatabase) return false
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "قاعدة البيانات غير مهيأة للإنتاج. يجب ضبط DATABASE_URL وتعطيل USE_MOCK_DATA.",
    )
  }
  return true
}

async function db() {
  const { prisma } = await import("./prisma")
  return prisma
}

export interface ComplaintFilters {
  status?: ComplaintStatus
  category?: string
  q?: string
  branch?: string
}

function fromOperation(row: any): Complaint {
  let details: Record<string, unknown> = {}
  if (typeof row.additionalData === "string" && row.additionalData) {
    try {
      const parsed: unknown = JSON.parse(row.additionalData)
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) details = parsed as Record<string, unknown>
    } catch {
      details = {}
    }
  }
  const location =
    row.location ||
    [row.governorate, row.directorate, row.subDistrict, row.villageOrNeighborhood]
      .filter(Boolean)
      .join(" - ") ||
    null

  return {
    id: row.id,
    referenceNo: row.operationNumber,
    type: row.type ?? "",
    operationNature: typeof details.operationNature === "string" ? details.operationNature : "جديدة",
    entryType: typeof details.entryType === "string" ? details.entryType : "فردي",
    batchId: typeof details.batchId === "string" ? details.batchId : null,
    projectFunder: typeof details.projectFunder === "string" ? details.projectFunder : null,
    projectSector: typeof details.projectSector === "string" ? details.projectSector : null,
    createdByName: row.createdBy ? (row.createdBy.name || row.createdBy.username || null) : null,
    parentOperationNumber: typeof details.parentOperationNumber === "string" ? details.parentOperationNumber : null,
    workflowStatus: typeof details.workflowStatus === "string" ? details.workflowStatus : "APPROVED",
    reviewNote: typeof details.reviewNote === "string" ? details.reviewNote : null,
    projectNumber: row.projectNumber ?? null,
    projectName: row.projectName ?? null,
    responseMessage: row.responseMessage ?? null,
    responseChannels: row.responseChannels ?? null,
    title: row.subject,
    description: row.description,
    category: row.primaryCategory || "أخرى",
    priority: row.priority as ComplaintPriority,
    status: row.status as ComplaintStatus,
    channel: row.channel,
    citizenName: row.applicantName,
    citizenEmail: row.citizenEmail ?? null,
    citizenPhone: row.phone ?? null,
    location,
    branch: row.branch ?? "",
    sensitivity: row.sensitivity ?? null,
    assignedToId: row.assignedToId ?? null,
    assignedTo: row.assignedUser
      ? { id: row.assignedUser.id, name: row.assignedUser.name }
      : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    minuteId: row.boxMinuteId ?? null,
    project: row.projectNumber
      ? { number: row.projectNumber, name: row.projectName ?? "" }
      : null,
  }
}

const complaintInclude = {
  assignedUser: { select: { id: true, name: true } },
  createdBy: { select: { name: true, username: true } },
} as const

export async function listComplaints(
  filters: ComplaintFilters = {},
): Promise<Complaint[]> {
  if (useMemoryStore()) {
    // Memory records do not carry verified branch ownership; fail closed for scoped requests.
    if (filters.branch) return []
    return memoryStore.listComplaints(filters)
  }

  const prisma = await db()
  const rows = await prisma.complaintOperation.findMany({
    where: {
      ...(filters.branch ? { branch: filters.branch } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.category ? { primaryCategory: filters.category } : {}),
      ...(filters.q
        ? {
            OR: [
              { subject: { contains: filters.q, mode: "insensitive" } },
              { operationNumber: { contains: filters.q, mode: "insensitive" } },
              { applicantName: { contains: filters.q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: complaintInclude,
    orderBy: { createdAt: "desc" },
  })
  return rows.map(fromOperation)
}

export async function getComplaint(id: string, branch?: string): Promise<Complaint | null> {
  if (useMemoryStore()) return branch ? null : memoryStore.getComplaint(id)
  const prisma = await db()
  const row = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], ...(branch ? { branch } : {}) },
    include: complaintInclude,
  })
  return row ? fromOperation(row) : null
}

export interface CreateComplaintInput {
  title: string
  description: string
  category: string
  priority: ComplaintPriority
  location?: string | null
  citizenName: string
  citizenEmail?: string | null
  citizenPhone?: string | null
  channel?: string
  minuteId?: string | null
  projectId?: string | null
  branch?: string
}

export async function createComplaint(
  input: CreateComplaintInput,
): Promise<Complaint> {
  if (useMemoryStore()) return memoryStore.createComplaint(input)

  const prisma = await db()
  const year = new Date().getFullYear()
  const referenceNo = `CMP-${year}-${randomUUID().slice(0, 8).toUpperCase()}`
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.complaintOperation.create({
      data: {
        operationNumber: referenceNo,
        type: "شكوى",
        status: "NEW",
        priority: input.priority,
        channel: input.channel ?? "WEB",
        applicantName: input.citizenName,
        gender: "",
        phone: input.citizenPhone ?? "",
        citizenEmail: input.citizenEmail ?? null,
        location: input.location ?? null,
        subject: input.title,
        description: input.description,
        primaryCategory: input.category,
        boxMinuteId: input.minuteId ?? null,
        ...(input.branch ? { branch: input.branch } : {}),
      },
      include: complaintInclude,
    })
    await tx.auditLog.create({
      data: {
        operationId: created.id,
        action: "CREATE",
        performedBy: "بوابة المستفيدين",
        details: "استلام شكوى جديدة عبر قناة الويب",
      },
    })
    return created
  })
  return fromOperation(row)
}

export interface UpdateComplaintInput {
  status?: ComplaintStatus
  priority?: ComplaintPriority
  assignedToId?: string | null
}

export async function updateComplaint(
  id: string,
  input: UpdateComplaintInput,
  branch?: string,
  performedBy = "النظام",
): Promise<Complaint | null> {
  if (useMemoryStore()) return branch ? null : memoryStore.updateComplaint(id, input)

  const prisma = await db()
  const existing = await prisma.complaintOperation.findFirst({
    where: { OR: [{ id }, { operationNumber: id }], ...(branch ? { branch } : {}) },
    select: { id: true },
  })
  if (!existing) return null

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.complaintOperation.update({
      where: { id: existing.id },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.priority ? { priority: input.priority } : {}),
        ...(input.assignedToId !== undefined
          ? { assignedToId: input.assignedToId }
          : {}),
      },
      include: complaintInclude,
    })
    await tx.auditLog.create({
      data: {
        operationId: updated.id,
        action: "UPDATE",
        performedBy,
        details: JSON.stringify({
          status: input.status,
          priority: input.priority,
          assignedToId: input.assignedToId,
        }),
      },
    })
    return updated
  })
  return fromOperation(row)
}

export async function listUsers(branch?: string): Promise<User[]> {
  if (useMemoryStore()) return memoryStore.listUsers(branch)
  const prisma = await db()
  const rows = await prisma.user.findMany({
    where: branch ? { branch } : undefined,
    select: {
      id: true,
      username: true,
      name: true,
      email: true,
      branch: true,
      role: true,
      active: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { name: "asc" },
  })
  return rows.map((row: {
    id: string; username: string; name: string; email: string | null; branch: string;
    role: string; active: boolean; createdAt: Date; updatedAt: Date;
  }) => ({
    id: row.id,
    username: row.username,
    name: row.name,
    email: row.email ?? "",
    branch: row.branch,
    role: row.role,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }))
}

// ==== حساب ملخص التقارير من العمليات المخزنة ====
export async function buildReportSummary(branch?: string): Promise<ReportSummary> {
  const rows = await listComplaints({ branch })
  const total = rows.length

  const byStatus = Object.fromEntries(
    STATUS_ORDER.map((s) => [s, 0]),
  ) as ReportSummary["byStatus"]
  const byPriority = Object.fromEntries(
    PRIORITY_ORDER.map((p) => [p, 0]),
  ) as ReportSummary["byPriority"]
  const byCategory: Record<string, number> = {}

  let resolvedCount = 0
  let resolutionDaysSum = 0
  let resolutionSamples = 0

  for (const complaint of rows) {
    byStatus[complaint.status] = (byStatus[complaint.status] ?? 0) + 1
    byPriority[complaint.priority] = (byPriority[complaint.priority] ?? 0) + 1
    byCategory[complaint.category] = (byCategory[complaint.category] ?? 0) + 1

    if (complaint.status === "RESOLVED" || complaint.status === "CLOSED") {
      resolvedCount++
      const created = new Date(complaint.createdAt).getTime()
      const updated = new Date(complaint.updatedAt ?? complaint.createdAt).getTime()
      const days = Math.max(0, (updated - created) / (1000 * 60 * 60 * 24))
      resolutionDaysSum += days
      resolutionSamples++
    }
  }

  return {
    total,
    byStatus,
    byCategory,
    byPriority,
    resolvedRate: total ? Math.round((resolvedCount / total) * 100) : 0,
    avgResolutionDays: resolutionSamples
      ? Math.round((resolutionDaysSum / resolutionSamples) * 10) / 10
      : 0,
  }
}
