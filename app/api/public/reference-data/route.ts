import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { BRANCHES } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchForGovernorate(governorate: string) {
  return Object.values(BRANCHES).find(item => item.key !== "General" && item.provinces.includes(governorate))
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const kind = params.get("kind") || ""
  const governorate = (params.get("governorate") || "").trim()
  const directorate = (params.get("directorate") || "").trim()
  const subDistrict = (params.get("subDistrict") || "").trim()
  const level = params.get("level") || "directorates"
  const cache = { headers: { "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600" } }

  try {
    if (kind === "governorates") {
      const items = Array.from(new Set(Object.values(BRANCHES).filter(item => item.key !== "General").flatMap(item => item.provinces))).sort()
      return NextResponse.json({ items }, cache)
    }

    if (kind === "locations") {
      if (!governorate || !branchForGovernorate(governorate)) {
        return NextResponse.json({ error: "المحافظة غير مدعومة في مرجع الاستقبال العام." }, { status: 422 })
      }
      let items: string[] = []
      if (level === "directorates") {
        const rows = await prisma.chmReferenceLocation.findMany({
          where: { active: true, governorate },
          distinct: ["directorate"],
          select: { directorate: true },
          orderBy: { directorate: "asc" },
          take: 20000,
        })
        items = rows.map(row => row.directorate).filter(Boolean)
      } else if (level === "subDistricts" && directorate) {
        const rows = await prisma.chmReferenceLocation.findMany({
          where: { active: true, governorate, directorate, subDistrict: { not: "" } },
          distinct: ["subDistrict"],
          select: { subDistrict: true },
          orderBy: { subDistrict: "asc" },
          take: 20000,
        })
        items = rows.map(row => row.subDistrict).filter(Boolean)
      } else if (level === "villages" && directorate && subDistrict) {
        const rows = await prisma.chmReferenceLocation.findMany({
          where: { active: true, governorate, directorate, subDistrict, village: { not: "" } },
          distinct: ["village"],
          select: { village: true },
          orderBy: { village: "asc" },
          take: 20000,
        })
        items = rows.map(row => row.village).filter(Boolean)
      } else {
        return NextResponse.json({ error: "تسلسل الموقع غير صحيح." }, { status: 422 })
      }
      return NextResponse.json({ items }, cache)
    }

    if (kind === "projects") {
      const number = (params.get("number") || "").trim()
      const name = (params.get("name") || params.get("q") || "").trim()
      if (number.length < 2 && name.length < 2) return NextResponse.json({ items: [] }, cache)
      const branch = governorate ? branchForGovernorate(governorate) : null
      if (governorate && !branch) return NextResponse.json({ error: "المحافظة غير مدعومة." }, { status: 422 })
      const search = [
        ...(number ? [{ projectNumber: { contains: number, mode: "insensitive" as const } }] : []),
        ...(name ? [{ projectName: { contains: name, mode: "insensitive" as const } }] : []),
      ]
      const projects = await prisma.chmReferenceProject.findMany({
        where: {
          active: true,
          ...(branch ? { OR: [{ branch: branch.key }, { branch: branch.name }, ...(branch.key === "Mukalla" ? [{ branch: "فرع حضرموت" }] : []), { branch: "" }] } : {}),
          AND: search,
        },
        select: { projectNumber: true, projectName: true },
        orderBy: { projectNumber: "asc" },
        take: 30,
      })
      return NextResponse.json({ items: projects.map(item => ({ id: item.projectNumber, name: item.projectName })) }, cache)
    }

    return NextResponse.json({ error: "نوع البيانات المرجعية غير معروف." }, { status: 422 })
  } catch (error) {
    console.error("Public reference lookup failed", error)
    return NextResponse.json({ error: "تعذر تحميل البيانات المرجعية العامة." }, { status: 500 })
  }
}
