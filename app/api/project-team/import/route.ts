import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import * as XLSX from "xlsx"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_FILE_SIZE = 8 * 1024 * 1024
const ROLE_ALIASES: Record<string, string> = {
  "المهندس الاستشاري": "CONSULTANT_ENGINEER",
  "الاستشاري المجتمعي": "COMMUNITY_CONSULTANT",
  "الفني المقيم": "RESIDENT_TECHNICIAN",
  "استشاري التوعية": "AWARENESS_CONSULTANT",
  "استشاري ادخار - تمكين - تدريب": "SAVINGS_EMPOWERMENT_TRAINING_CONSULTANT",
  "تدريب": "TRAINING",
  "اخرى": "OTHER",
}
function cell(row: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === "string" && value.trim()) return value.trim()
    if (typeof value === "number") return String(value)
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10)
  }
  return ""
}
function dateValue(value: string): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && ![GENERAL_ADMIN_ROLE, SYSTEM_ADMIN_ROLE].includes(user.role as never)) {
    return NextResponse.json({ error: "استيراد فريق المشروع متاح لمسؤولي النظام فقط." }, { status: 403 })
  }

  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: "ملف الاستيراد غير صالح." }, { status: 400 }) }
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "اختر ملف Excel لفريق المشروع." }, { status: 422 })
  if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "حجم الملف يتجاوز 8 ميجابايت." }, { status: 413 })

  const sourceSystem = "manual_excel"
  const fullSnapshot = form.get("mode") === "full_snapshot"
  let rows: Record<string, unknown>[]
  try {
    const workbook = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer", cellDates: true })
    const sheetName = workbook.SheetNames.find(name => name === "فريق_المشروع") || workbook.SheetNames[0]
    if (!sheetName) throw new Error("missing sheet")
    rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], { defval: "" })
  } catch {
    return NextResponse.json({ error: "تعذر قراءة ملف Excel. تحقق من سلامة المصنف وأسماء الأعمدة." }, { status: 400 })
  }

  const roles = await prisma.projectTeamRole.findMany({ where: { active: true }, select: { id: true, roleCode: true, roleName: true } })
  const roleByCode = new Map(roles.map(role => [role.roleCode, role]))
  const roleByName = new Map(roles.map(role => [role.roleName, role]))
  const validationErrors: Array<{ row: number; projectNumber: string; error: string }> = []
  const valid: Array<{ row: number; projectNumber: string; roleId: string; staffCode: string; username: string; fullName: string; phone: string; notes: string; activeFrom: Date | null; activeTo: Date | null }> = []

  rows.forEach((row, index) => {
    const projectNumber = cell(row, "رقم المشروع", "project_number", "projectNumber")
    const rawRole = cell(row, "role_code", "roleCode", "الدور", "المسمى الوظيفي", "role_name", "roleName")
    const roleCode = ROLE_ALIASES[rawRole] || rawRole
    const role = roleByCode.get(roleCode) || roleByName.get(rawRole)
    const fullName = cell(row, "اسم العضو", "الاسم", "full_name", "fullName")
    const staffCode = cell(row, "رمز الموظف", "staff_code", "staffCode")
    const username = cell(row, "اسم المستخدم", "username")
    const phone = cell(row, "الهاتف", "phone")
    const notes = cell(row, "ملاحظات", "notes")
    const activeFromRaw = cell(row, "تاريخ البداية", "active_from", "activeFrom")
    const activeToRaw = cell(row, "تاريخ النهاية", "active_to", "activeTo")
    const activeFrom = dateValue(activeFromRaw)
    const activeTo = dateValue(activeToRaw)
    const errors: string[] = []
    if (!projectNumber) errors.push("رقم المشروع مطلوب")
    if (!role) errors.push("الدور غير معرّف ضمن الأدوار المعتمدة")
    if (!fullName) errors.push("اسم العضو مطلوب")
    if (activeFromRaw && !activeFrom) errors.push("تاريخ البداية غير صحيح")
    if (activeToRaw && !activeTo) errors.push("تاريخ النهاية غير صحيح")
    if (activeFrom && activeTo && activeTo < activeFrom) errors.push("تاريخ النهاية يسبق تاريخ البداية")
    if (errors.length) validationErrors.push({ row: index + 2, projectNumber, error: errors.join("؛ ") })
    else valid.push({ row: index + 2, projectNumber, roleId: role!.id, staffCode, username, fullName, phone, notes, activeFrom, activeTo })
  })

  const usernames = Array.from(new Set(valid.map(row => row.username).filter(Boolean)))
  const linkedUsers = usernames.length ? await prisma.user.findMany({ where: { username: { in: usernames }, active: true }, select: { id: true, username: true } }) : []
  const userIds = new Map(linkedUsers.map(account => [account.username, account.id]))
  for (const row of valid) {
    if (row.username && !userIds.has(row.username)) {
      validationErrors.push({ row: row.row, projectNumber: row.projectNumber, error: "اسم المستخدم غير موجود أو الحساب غير نشط" })
    }
  }
  const validRows = valid.filter(row => !row.username || userIds.has(row.username))

  const projectNumbers = Array.from(new Set(validRows.map(row => row.projectNumber)))
  const projects = await prisma.chmReferenceProject.findMany({
    where: { projectNumber: { in: projectNumbers }, active: true },
    select: { projectNumber: true },
  })
  const knownProjects = new Set(projects.map(project => project.projectNumber))
  const accepted = validRows.filter(row => {
    if (knownProjects.has(row.projectNumber)) return true
    validationErrors.push({ row: row.row, projectNumber: row.projectNumber, error: "المشروع غير موجود أو غير نشط في المرجع المركزي" })
    return false
  })

  const batchId = randomUUID()
  const batch = await prisma.projectTeamImportBatch.create({
    data: {
      id: batchId, fileName: file.name.slice(0, 255), sourceSystem, status: "VALIDATING",
      rowsRead: rows.length, rowsAccepted: 0, rowsRejected: validationErrors.length,
      importedById: user.id, validationErrors: validationErrors as never,
    },
    select: { id: true },
  })

  let imported = 0
  let deactivated = 0
  try {
    await prisma.$transaction(async tx => {
      const importedAssignmentIds: string[] = []
      for (const row of accepted) {
        const existing = await tx.projectTeamAssignment.findFirst({
          where: {
            projectNumber: row.projectNumber,
            roleId: row.roleId,
            ...(row.staffCode ? { staffCode: row.staffCode } : { staffCode: null, fullName: row.fullName }),
          },
          select: { id: true },
        })
        if (existing) {
          await tx.projectTeamAssignment.update({
            where: { id: existing.id },
            data: {
              fullName: row.fullName, phone: row.phone || null, userId: row.username ? (userIds.get(row.username) || null) : null, active: true,
              activeFrom: row.activeFrom, activeTo: row.activeTo, notes: row.notes || null, sourceSystem, sourceBatchId: batch.id,
            },
            select: { id: true },
          })
          importedAssignmentIds.push(existing.id)
        } else {
          const created = await tx.projectTeamAssignment.create({
            data: {
              projectNumber: row.projectNumber, roleId: row.roleId, userId: row.username ? (userIds.get(row.username) || null) : null, staffCode: row.staffCode || null,
              fullName: row.fullName, phone: row.phone || null, active: true,
              activeFrom: row.activeFrom, activeTo: row.activeTo, notes: row.notes || null, sourceSystem,
              sourceBatchId: batch.id, createdById: user.id,
            },
            select: { id: true },
          })
          importedAssignmentIds.push(created.id)
        }
        imported += 1
      }
      // Only an explicitly requested, fully valid snapshot can deactivate omitted
      // memberships. Incremental uploads never deactivate anyone.
      if (fullSnapshot && validationErrors.length === 0 && importedAssignmentIds.length > 0) {
        const result = await tx.projectTeamAssignment.updateMany({
          where: {
            projectNumber: { in: projectNumbers },
            active: true,
            id: { notIn: importedAssignmentIds },
          },
          data: { active: false, activeTo: new Date(), sourceBatchId: batch.id },
        })
        deactivated = result.count
      }
      await tx.projectTeamImportBatch.update({
        where: { id: batch.id },
        data: {
          status: validationErrors.length ? "COMPLETED_WITH_ERRORS" : "COMPLETED",
          rowsAccepted: imported, rowsRejected: validationErrors.length,
          validationErrors: validationErrors as never, completedAt: new Date(),
        },
      })
    })
  } catch (error) {
    await prisma.projectTeamImportBatch.update({
      where: { id: batch.id },
      data: { status: "FAILED", rowsAccepted: 0, rowsRejected: rows.length, completedAt: new Date(), validationErrors: [{ row: 0, error: "فشل حفظ الدفعة؛ لم يتم تطبيق أي صف." }] as never },
    }).catch(() => undefined)
    console.error("Project team import failed", error)
    return NextResponse.json({ error: "فشل استيراد فريق المشروع؛ لم يتم تطبيق تغييرات جزئية." }, { status: 500 })
  }

  return NextResponse.json({
    success: true, batchId: batch.id, rowsRead: rows.length, rowsAccepted: imported,
    rowsRejected: validationErrors.length, deactivated, validationErrors,
    message: fullSnapshot && validationErrors.length === 0
      ? `تم استيراد الدفعة وتعطيل ${deactivated} عضوية مستبعدة دون حذف تاريخها.`
      : "تم استيراد الأعضاء المقبولين دون حذف السجلات التاريخية أو تعطيل أي عضوية. تُعرض أخطاء الصفوف للمراجعة.",
  }, { status: validationErrors.length ? 207 : 201 })
}
