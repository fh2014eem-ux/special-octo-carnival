import { timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

function matches(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export async function GET(request: Request) {
  const expected = process.env.CHM_WASIL_REFERENCE_API_KEY
  if (!expected) return NextResponse.json({ error: "واجهة المرجع لتطبيق واصل غير مفعلة." }, { status: 503 })
  const supplied = request.headers.get("x-chm-wasil-key") || ""
  if (!supplied || !matches(supplied, expected)) return NextResponse.json({ error: "مفتاح تطبيق واصل غير صحيح." }, { status: 401 })

  const params = new URL(request.url).searchParams
  const kind = params.get("kind") || "all"
  if (!["all", "projects", "locations", "categories"].includes(kind)) return NextResponse.json({ error: "نوع البيانات المرجعية غير صحيح." }, { status: 422 })
  try {
    const [projects, locations, categories] = await Promise.all([
      kind === "all" || kind === "projects" ? prisma.chmReferenceProject.findMany({
        where: { active: true }, orderBy: { projectNumber: "asc" },
        select: { projectNumber: true, projectName: true, branch: true, data: true, updatedAt: true },
      }) : Promise.resolve([]),
      kind === "all" || kind === "locations" ? prisma.chmReferenceLocation.findMany({
        where: { active: true }, orderBy: [{ governorate: "asc" }, { directorate: "asc" }, { subDistrict: "asc" }, { village: "asc" }],
        select: { locationKey: true, governorate: true, directorate: true, subDistrict: true, village: true, updatedAt: true },
      }) : Promise.resolve([]),
      kind === "all" || kind === "categories" ? prisma.chmReferenceCategory.findMany({
        where: { active: true }, orderBy: [{ primaryCategory: "asc" }, { subCategory: "asc" }, { secondSubCategory: "asc" }],
        select: { categoryKey: true, primaryCategory: true, subCategory: true, secondSubCategory: true, updatedAt: true },
      }) : Promise.resolve([]),
    ])
    await prisma.auditLog.create({
      data: {
        operationId: "WASIL_REFERENCE_READ",
        action: "WASIL_REFERENCE_DATA_READ",
        performedBy: (request.headers.get("x-chm-wasil-client") || "WASIL_API_CLIENT").slice(0, 120),
        details: JSON.stringify({ kind, projectCount: projects.length, locationCount: locations.length, categoryCount: categories.length }),
      },
    })
    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      source: "CHM-SFD",
      data: { projects, locations, categories },
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("Wasil reference API failed", error)
    return NextResponse.json({ error: "تعذر جلب البيانات المرجعية المركزية." }, { status: 500 })
  }
}
