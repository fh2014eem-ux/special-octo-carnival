import { timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import * as XLSX from "xlsx"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

const MAX_BODY_BYTES = 4 * 1024 * 1024
type ReferenceKind = "locations" | "projects" | "categories"

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

function normalizeHeader(value: string) {
  return value.normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[\s_\-./\\]+/g, "")
    .toLowerCase()
}

function clean(value: unknown, max = 500) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value).trim().slice(0, max)
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : ""
}

function columnIndex(headers: string[], aliases: string[]) {
  const normalized = new Set(aliases.map(normalizeHeader))
  return headers.findIndex(header => normalized.has(normalizeHeader(header)))
}

function getCell(row: unknown[], index: number) {
  return index < 0 ? "" : clean(row[index])
}

function isEmptyRow(row: unknown[]) {
  return row.every(value => clean(value) === "")
}

function isExpectedHeaderRow(headers: string[], kind: ReferenceKind) {
  if (kind === "locations") {
    return columnIndex(headers, ["المحافظة"]) >= 0 &&
      columnIndex(headers, ["المديرية"]) >= 0 &&
      columnIndex(headers, ["العزلة", "العزله"]) >= 0 &&
      columnIndex(headers, ["القرية/الحي", "القرية", "الحي"]) >= 0
  }
  if (kind === "categories") {
    return columnIndex(headers, ["التصنيف الرئيسي"]) >= 0 &&
      columnIndex(headers, ["التصنيف الفرعي"]) >= 0 &&
      columnIndex(headers, ["التصنيف الفرعي الثاني", "التصنيف الفرعي الثانوي"]) >= 0
  }
  return columnIndex(headers, ["رقم المشروع", "رقم_المشروع"]) >= 0 &&
    (columnIndex(headers, ["اسم المشروع", "اسم المشروع بالانجليزي", "اسم المشروع بالإنجليزية"]) >= 0 ||
     columnIndex(headers, ["اسم المشروع بالعربي", "اسم المشروع باللغة العربية"]) >= 0)
}

function parseLocations(headers: string[], rows: unknown[][]) {
  const columns = {
    governorate: columnIndex(headers, ["المحافظة"]),
    directorate: columnIndex(headers, ["المديرية"]),
    subDistrict: columnIndex(headers, ["العزلة", "العزله"]),
    village: columnIndex(headers, ["القرية/الحي", "القرية", "الحي"]),
  }
  if (columns.governorate < 0 || columns.directorate < 0 || columns.subDistrict < 0 || columns.village < 0) {
    throw new Error("أعمدة ملف المواقع المطلوبة هي: المحافظة، المديرية، العزلة، القرية/الحي.")
  }

  const unique = new Map<string, { location_key: string; governorate: string; directorate: string; sub_district: string; village: string }>()
  let emptyRows = 0
  let duplicateRows = 0
  const invalidRows: number[] = []

  rows.forEach((row, index) => {
    if (isEmptyRow(row)) { emptyRows++; return }
    const governorate = getCell(row, columns.governorate)
    const directorate = getCell(row, columns.directorate)
    const subDistrict = getCell(row, columns.subDistrict)
    const village = getCell(row, columns.village)
    if (!governorate || !directorate) { invalidRows.push(index + 2); return }
    const identity = [governorate, directorate, subDistrict, village].join("\u001f")
    if (unique.has(identity)) { duplicateRows++; return }
    unique.set(identity, { location_key: identity, governorate, directorate, sub_district: subDistrict, village })
  })

  if (invalidRows.length) throw new Error(`توجد صفوف مواقع بلا محافظة أو مديرية: ${invalidRows.slice(0, 10).join("، ")}.`)
  if (!unique.size) throw new Error("لم يعثر النظام على سجلات مواقع صالحة للاستيراد.")
  return { records: [...unique.values()], emptyRows, duplicateRows }
}

function parseCategories(headers: string[], rows: unknown[][]) {
  const columns = {
    primary: columnIndex(headers, ["التصنيف الرئيسي"]),
    sub: columnIndex(headers, ["التصنيف الفرعي"]),
    second: columnIndex(headers, ["التصنيف الفرعي الثاني", "التصنيف الفرعي الثانوي"]),
  }
  if (columns.primary < 0 || columns.sub < 0 || columns.second < 0) {
    throw new Error("ملف التصنيفات يجب أن يحتوي على: التصنيف الرئيسي، التصنيف الفرعي، التصنيف الفرعي الثاني.")
  }
  const unique = new Map<string, { category_key: string; primary_category: string; sub_category: string; second_sub_category: string }>()
  let emptyRows = 0
  let duplicateRows = 0
  const invalidRows: number[] = []
  rows.forEach((row, index) => {
    if (isEmptyRow(row)) { emptyRows++; return }
    const primary = getCell(row, columns.primary)
    const sub = getCell(row, columns.sub)
    const second = getCell(row, columns.second)
    if (!primary || !sub) { invalidRows.push(index + 2); return }
    const identity = [primary, sub, second].join("\u001f")
    if (unique.has(identity)) { duplicateRows++; return }
    unique.set(identity, { category_key: identity, primary_category: primary, sub_category: sub, second_sub_category: second })
  })
  if (invalidRows.length) throw new Error(`توجد صفوف تصنيفات بلا تصنيف رئيسي أو فرعي: ${invalidRows.slice(0, 10).join("، ")}.`)
  if (!unique.size) throw new Error("لم يعثر النظام على تصنيفات صالحة للاستيراد.")
  return { records: [...unique.values()], emptyRows, duplicateRows }
}
function parseProjects(headers: string[], rows: unknown[][]) {
  const columns = {
    number: columnIndex(headers, ["رقم المشروع", "رقم_المشروع"]),
    name: columnIndex(headers, ["اسم المشروع", "اسم المشروع بالانجليزي", "اسم المشروع بالإنجليزية"]),
    arabicName: columnIndex(headers, ["اسم المشروع بالعربي", "اسم المشروع باللغة العربية"]),
    funder: columnIndex(headers, ["الممول"]),
    officer: columnIndex(headers, ["ضابط المشروع"]),
    sectorMain: columnIndex(headers, ["القطاع الرئيسي"]),
    sectorSub: columnIndex(headers, ["القطاع الفرعي"]),
    unit: columnIndex(headers, ["الوحدة", "الوحده"]),
    intervention: columnIndex(headers, ["نوع التدخل"]),
    projectType: columnIndex(headers, ["نوع المشروع"]),
    agreement: columnIndex(headers, ["الاتفاقية"]),
    agreementDate: columnIndex(headers, ["تاريخ الاتفاقية"]),
    startDate: columnIndex(headers, ["تاريخ البدء"]),
    endDate: columnIndex(headers, ["تاريخ الانتهاء"]),
    progress: columnIndex(headers, ["نسبة الإنجاز", "نسبة الانجاز"]),
    governorate: columnIndex(headers, ["المحافظة"]),
    directorate: columnIndex(headers, ["المديرية"]),
    branch: columnIndex(headers, ["الفرع"]),
    status: columnIndex(headers, ["حالة المشروع"]),
    sector: columnIndex(headers, ["القطاع"]),
    siteHandoverDate: columnIndex(headers, ["تاريخ استلام الموقع"]),
    signatureDate: columnIndex(headers, ["تاريخ التوقيع"]),
    financialProgress: columnIndex(headers, ["الانجاز المالي", "الإنجاز المالي"]),
    physicalProgress: columnIndex(headers, ["الانجاز المادي", "الإنجاز المادي"]),
  }
  if (columns.number < 0 || (columns.name < 0 && columns.arabicName < 0)) {
    throw new Error("ملف المشاريع يجب أن يحتوي على رقم المشروع واسم المشروع أو الاسم العربي.")
  }

  const unique = new Map<string, { project_number: string; project_name: string; branch: string; data: Record<string, unknown> }>()
  let emptyRows = 0
  const duplicateNumbers: string[] = []
  const invalidRows: number[] = []
  let nonEmptyProjectRows = 0
  let branchLikeArabicNameValues = 0
  let populatedBranchColumn = 0

  rows.forEach((row, index) => {
    if (isEmptyRow(row)) { emptyRows++; return }
    const number = getCell(row, columns.number)
    const name = getCell(row, columns.name)
    const arabicName = getCell(row, columns.arabicName)
    nonEmptyProjectRows++
    if (/^فرع\s+/u.test(arabicName)) branchLikeArabicNameValues++
    if (getCell(row, columns.branch)) populatedBranchColumn++
    if (!number || (!name && !arabicName)) { invalidRows.push(index + 2); return }
    if (unique.has(number)) { duplicateNumbers.push(number); return }
    const sourceColumns = headers.reduce<Record<string, string>>((result, header, column) => {
      const key = clean(header, 150)
      if (key) result[key] = getCell(row, column)
      return result
    }, {})
    const data = {
      arabicName, sourceName: name, funder: getCell(row, columns.funder),
      officer: getCell(row, columns.officer), sectorMain: getCell(row, columns.sectorMain),
      sectorSub: getCell(row, columns.sectorSub), unit: getCell(row, columns.unit),
      interventionType: getCell(row, columns.intervention), projectType: getCell(row, columns.projectType),
      agreement: getCell(row, columns.agreement), agreementDate: getCell(row, columns.agreementDate),
      startDate: getCell(row, columns.startDate), endDate: getCell(row, columns.endDate),
      progress: getCell(row, columns.progress), governorate: getCell(row, columns.governorate),
      directorate: getCell(row, columns.directorate), sector: getCell(row, columns.sector) || getCell(row, columns.sectorMain),
      siteHandoverDate: getCell(row, columns.siteHandoverDate), signatureDate: getCell(row, columns.signatureDate),
      financialProgress: getCell(row, columns.financialProgress), physicalProgress: getCell(row, columns.physicalProgress),
      sourceColumns,
    }
    unique.set(number, {
      project_number: number,
      project_name: arabicName || name,
      branch: getCell(row, columns.branch),
      data,
    })
  })

  if (
    nonEmptyProjectRows >= 5 &&
    branchLikeArabicNameValues >= Math.ceil(nonEmptyProjectRows * 0.7) &&
    populatedBranchColumn < Math.ceil(nonEmptyProjectRows * 0.2)
  ) {
    throw new Error("تعارض محتمل في عناوين ملف المشاريع: عمود «اسم المشروع بالعربي» يحتوي في معظم صفوفه على أسماء فروع، بينما عمود «الفرع» شبه فارغ. أوقف النظام الاستيراد لحماية أسماء المشاريع وبياناتها. يرجى تصحيح صف العناوين أو اختيار نسخة Excel المطابقة قبل إعادة المحاولة.")
  }
  if (invalidRows.length) throw new Error(`توجد صفوف مشاريع بلا رقم أو اسم مشروع: ${invalidRows.slice(0, 10).join("، ")}.`)
  if (duplicateNumbers.length) throw new Error(`أرقام مشاريع مكررة: ${[...new Set(duplicateNumbers)].slice(0, 10).join("، ")}.`)
  if (!unique.size) throw new Error("لم يعثر النظام على مشاريع صالحة للاستيراد.")
  return { records: [...unique.values()], emptyRows }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser()
  const configuredSecret = process.env.CHM_REFERENCE_SYNC_SECRET || ""
  const suppliedSecret = request.headers.get("x-chm-sync-secret") || ""
  const isDriveSync = Boolean(configuredSecret && suppliedSecret && safeEqual(configuredSecret, suppliedSecret))

  if (!isDriveSync && (!user || !isSystemAdministrator(user))) {
    return NextResponse.json({ error: "يقتصر استيراد البيانات المرجعية على مدير النظام أو خدمة المزامنة المعتمدة." }, { status: 403 })
  }

  try {
    let body: Record<string, unknown>
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const formData = await request.formData()
      const kindValue = formData.get("kind")
      const file = formData.get("file")
      if (kindValue !== "locations" && kindValue !== "projects" && kindValue !== "categories") throw new Error("نوع المرجع غير صحيح.")
      if (!(file instanceof File) || file.size === 0) throw new Error("يرجى اختيار ملف Excel أو CSV صالح.")
      if (file.size > MAX_BODY_BYTES) {
        return NextResponse.json({ error: "حجم الملف يتجاوز الحد المسموح وهو 4 ميجابايت." }, { status: 413 })
      }
      const extension = file.name.split(".").pop()?.toLowerCase()
      if (extension !== "xlsx" && extension !== "csv") throw new Error("الصيغ المدعومة هي XLSX وCSV فقط.")
      const workbook = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer", cellDates: true })
      let selected: { sheetName: string; headers: string[]; rows: unknown[][] } | null = null
      for (const sheetName of workbook.SheetNames) {
        const worksheet = workbook.Sheets[sheetName]
        const matrix = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "", raw: false }) as unknown[][]
        const headerRowIndex = matrix.slice(0, 20).findIndex(row => isExpectedHeaderRow(row.map(value => clean(value, 150)), kindValue))
        if (headerRowIndex >= 0) {
          selected = {
            sheetName,
            headers: matrix[headerRowIndex].map(value => clean(value, 150)),
            rows: matrix.slice(headerRowIndex + 1).filter(row => !isEmptyRow(row)),
          }
          break
        }
      }
      if (!selected) throw new Error("لم يعثر النظام على ورقة بعناوين الأعمدة المطلوبة في الملف.")
      body = {
        kind: kindValue,
        sourceFileName: file.name,
        sourceFileId: "",
        sheetName: selected.sheetName,
        dryRun: formData.get("dryRun") === "true",
        replaceExisting: formData.get("replaceExisting") === "true",
        headers: selected.headers,
        rows: selected.rows,
      }
    } else {
      const raw = await request.text()
      if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
        return NextResponse.json({ error: "حجم دفعة المزامنة يتجاوز الحد المسموح." }, { status: 413 })
      }
      const parsed: unknown = JSON.parse(raw)
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("صيغة الطلب غير صحيحة.")
      body = parsed as Record<string, unknown>
    }
    const kind = body.kind as ReferenceKind
    if (kind !== "locations" && kind !== "projects" && kind !== "categories") throw new Error("نوع المرجع يجب أن يكون locations أو projects أو categories.")
    const headers = Array.isArray(body.headers) ? body.headers.map(value => clean(value, 150)) : []
    const rows = Array.isArray(body.rows) ? body.rows.filter(Array.isArray) as unknown[][] : []
    if (!headers.length || !rows.length) throw new Error("لا توجد رؤوس أعمدة أو صفوف بيانات في دفعة المزامنة.")

    const sourceFileName = clean(body.sourceFileName, 180) || `${kind}.xlsx`
    const sourceFileId = clean(body.sourceFileId, 150)
    const parsedData = kind === "locations"
      ? parseLocations(headers, rows)
      : kind === "projects"
        ? parseProjects(headers, rows)
        : parseCategories(headers, rows)
    if (body.dryRun === true) {
      return NextResponse.json({
        success: true, dryRun: true, kind, sourceFileName,
        receivedRows: rows.length, importedRows: parsedData.records.length,
        emptyRows: parsedData.emptyRows,
        duplicateRows: "duplicateRows" in parsedData ? parsedData.duplicateRows : 0,
        sample: parsedData.records.slice(0, 5),
        message: "اجتاز الملف فحص الأعمدة والسجلات. لم يتم تعديل قاعدة البيانات.",
      }, { status: 200, headers: { "Cache-Control": "no-store" } })
    }
    const importedBy = user?.id || "google-drive-sync"
    const result = await prisma.$transaction(async tx => {
      if (kind === "locations") {
        const records = parsedData.records as ReturnType<typeof parseLocations>["records"]
        if (body.replaceExisting === true) {
          await tx.$executeRaw`UPDATE chm_reference_locations SET active = false, updated_at = now() WHERE active = true`
        }
        await tx.$executeRaw`
          INSERT INTO chm_reference_locations (location_key, governorate, directorate, sub_district, village, active, updated_at)
          SELECT r.location_key, r.governorate, r.directorate, r.sub_district, r.village, true, now()
          FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS r(
            location_key text, governorate text, directorate text, sub_district text, village text
          )
          ON CONFLICT (location_key) DO UPDATE SET
            governorate = EXCLUDED.governorate, directorate = EXCLUDED.directorate,
            sub_district = EXCLUDED.sub_district, village = EXCLUDED.village,
            active = true, updated_at = now()
        `
      } else if (kind === "projects") {
        const records = parsedData.records as ReturnType<typeof parseProjects>["records"]
        if (body.replaceExisting === true) {
          await tx.$executeRaw`UPDATE chm_reference_projects SET active = false, updated_at = now() WHERE active = true`
        }
        await tx.$executeRaw`
          INSERT INTO chm_reference_projects (project_number, project_name, branch, data, active, updated_at)
          SELECT r.project_number, r.project_name, r.branch, r.data, true, now()
          FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS r(
            project_number text, project_name text, branch text, data jsonb
          )
          ON CONFLICT (project_number) DO UPDATE SET
            project_name = EXCLUDED.project_name, branch = EXCLUDED.branch,
            data = EXCLUDED.data, active = true, updated_at = now()
        `
      } else {
        const records = parsedData.records as ReturnType<typeof parseCategories>["records"]
        if (body.replaceExisting === true) {
          await tx.$executeRaw`UPDATE chm_reference_categories SET active = false, updated_at = now() WHERE active = true`
        }
        await tx.$executeRaw`
          INSERT INTO chm_reference_categories (category_key, primary_category, sub_category, second_sub_category, active, updated_at)
          SELECT r.category_key, r.primary_category, r.sub_category, r.second_sub_category, true, now()
          FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS r(
            category_key text, primary_category text, sub_category text, second_sub_category text
          )
          ON CONFLICT (category_key) DO UPDATE SET
            primary_category = EXCLUDED.primary_category, sub_category = EXCLUDED.sub_category,
            second_sub_category = EXCLUDED.second_sub_category, active = true, updated_at = now()
        `
      }

      const rowCounts = {
        kind, receivedRows: rows.length, importedRows: parsedData.records.length,
        emptyRows: parsedData.emptyRows, duplicateRows: "duplicateRows" in parsedData ? parsedData.duplicateRows : 0,
        sourceFileId, sourceFileName, sheetName: clean(body.sheetName, 120),
        syncSource: isDriveSync ? "google-drive" : "manual-admin",
        replaceExisting: body.replaceExisting === true,
      }
      const log = await tx.chmReferenceImport.create({
        data: { fileName: sourceFileName, importedBy, rowCounts },
        select: { id: true, createdAt: true },
      })
      return { ...rowCounts, importId: log.id, importedAt: log.createdAt }
    }, { maxWait: 10000, timeout: 55000 })

    return NextResponse.json({ success: true, ...result }, { status: 200, headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر استيراد البيانات المرجعية."
    console.error("Reference import failed", { message })
    return NextResponse.json({ success: false, error: message }, { status: 422, headers: { "Cache-Control": "no-store" } })
  }
}
