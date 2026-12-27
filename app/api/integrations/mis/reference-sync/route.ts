import { randomUUID, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function secretMatches(value: string, expected: string) {
  const a = Buffer.from(value)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}
function text(value: unknown, max = 300) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

export async function POST(request: Request) {
  const expected = process.env.CHM_MIS_INTEGRATION_API_KEY
  if (!expected) return NextResponse.json({ error: "تكامل MIS غير مفعل في هذه البيئة." }, { status: 503 })
  const supplied = request.headers.get("x-chm-mis-key") || ""
  if (!supplied || !secretMatches(supplied, expected)) return NextResponse.json({ error: "مفتاح تكامل MIS غير صحيح." }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = record(await request.json())
  } catch {
    return NextResponse.json({ error: "صيغة دفعة المزامنة غير صحيحة." }, { status: 400 })
  }
  const batchId = text(body.batchId, 160)
  const projects = Array.isArray(body.projects) ? body.projects : []
  const locations = Array.isArray(body.locations) ? body.locations : []
  if (!batchId || projects.length > 5000 || locations.length > 20000 || (!projects.length && !locations.length)) {
    return NextResponse.json({ error: "رقم الدفعة مطلوب، والحد الأقصى 5000 مشروع و20000 موقع في الدفعة." }, { status: 422 })
  }
  const existing = await prisma.chmMisSyncLog.findUnique({ where: { batchId }, select: { id: true, status: true, summary: true } })
  if (existing) return NextResponse.json({ item: existing, duplicate: true }, { status: 200 })

  const log = await prisma.chmMisSyncLog.create({
    data: { batchId, status: "PROCESSING", summary: { receivedProjects: projects.length, receivedLocations: locations.length } },
    select: { id: true },
  })
  let projectCount = 0
  let locationCount = 0
  try {
    const normalizedProjects = projects.map((value, index) => {
      const item = record(value)
      const projectNumber = text(item.projectNumber ?? item.number, 100)
      const projectName = text(item.projectName ?? item.name, 500)
      if (!projectNumber || !projectName) throw new Error(`بيانات المشروع رقم ${index + 1} ناقصة.`)
      const data = record(item.data)
      const standard: Record<string, unknown> = { ...data }
      const optionalValues: Record<string, unknown> = {
        status: item.status ?? data.status,
        projectStatus: item.projectStatus ?? data.projectStatus ?? item.status ?? data.status,
        completionRate: item.completionRate ?? data.completionRate,
        disbursementRate: item.disbursementRate ?? data.disbursementRate,
        projectOfficer: item.projectOfficer ?? data.projectOfficer,
        projectManager: item.projectManager ?? data.projectManager,
        sector: item.sector ?? data.sector,
        funder: item.funder ?? data.funder,
        team: item.team ?? data.team,
        teamMembers: item.teamMembers ?? data.teamMembers,
        responsiblePersons: item.responsiblePersons ?? data.responsiblePersons,
        misUpdatedAt: item.updatedAt,
      }
      for (const [key, value] of Object.entries(optionalValues)) {
        if (value !== undefined) standard[key] = value
      }
      return {
        projectNumber, projectName, branch: text(item.branch, 100),
        active: item.active !== false, activeProvided: typeof item.active === "boolean",
        data: standard as never,
      }
    })
    const normalizedLocations = locations.map((value, index) => {
      const item = record(value)
      const locationKey = text(item.locationKey, 300)
      const governorate = text(item.governorate, 100)
      const directorate = text(item.directorate, 150)
      if (!locationKey || !governorate || !directorate) throw new Error(`بيانات الموقع رقم ${index + 1} ناقصة.`)
      return {
        locationKey, governorate, directorate,
        subDistrict: text(item.subDistrict, 150),
        village: text(item.village, 200),
        active: item.active !== false,
        activeProvided: typeof item.active === "boolean",
        subDistrictProvided: typeof item.subDistrict === "string",
        villageProvided: typeof item.village === "string",
      }
    })

    await prisma.$transaction(async tx => {
      for (const project of normalizedProjects) {
        const previous = await tx.chmReferenceProject.findUnique({ where: { projectNumber: project.projectNumber }, select: { data: true, branch: true, active: true } })
        const { activeProvided, ...createData } = project
        await tx.chmReferenceProject.upsert({
          where: { projectNumber: project.projectNumber },
          create: createData,
          update: {
            projectName: project.projectName,
            ...(project.branch ? { branch: project.branch } : {}),
            ...(activeProvided ? { active: project.active } : {}),
            data: { ...record(previous?.data), ...record(project.data) } as never,
          },
        })
        projectCount++
      }
      for (const location of normalizedLocations) {
        const { activeProvided, subDistrictProvided, villageProvided, ...createData } = location
        await tx.chmReferenceLocation.upsert({
          where: { locationKey: location.locationKey },
          create: createData,
          update: {
            governorate: location.governorate, directorate: location.directorate,
            ...(subDistrictProvided ? { subDistrict: location.subDistrict } : {}),
            ...(villageProvided ? { village: location.village } : {}),
            ...(activeProvided ? { active: location.active } : {}),
          },
        })
        locationCount++
      }
      await tx.chmMisSyncLog.update({
        where: { id: log.id },
        data: {
          status: "COMPLETED", completedAt: new Date(),
          summary: { projectsReceived: projects.length, projectsUpserted: projectCount, locationsReceived: locations.length, locationsUpserted: locationCount },
        },
      })
    })
    return NextResponse.json({ batchId, status: "COMPLETED", projectsUpserted: projectCount, locationsUpserted: locationCount })
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1000) : "تعذر تطبيق دفعة المزامنة."
    await prisma.chmMisSyncLog.update({ where: { id: log.id }, data: { status: "FAILED", completedAt: new Date(), error: message, summary: { projectsReceived: projects.length, locationsReceived: locations.length, projectsAttemptedBeforeRollback: projectCount, locationsAttemptedBeforeRollback: locationCount } } })
    console.error("MIS reference sync failed", { batchId, error })
    return NextResponse.json({ error: message, batchId, status: "FAILED" }, { status: 422 })
  }
}
