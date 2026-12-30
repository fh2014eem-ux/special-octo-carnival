import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { BRANCHES } from "@/lib/data/constants"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchConfig(branch: string) {
  const aliases: Record<string, keyof typeof BRANCHES> = {
    "فرع حضرموت": "Mukalla",
  }
  const canonicalKey = aliases[branch]
  return (canonicalKey ? BRANCHES[canonicalKey] : undefined) ||
    BRANCHES[branch as keyof typeof BRANCHES] ||
    Object.values(BRANCHES).find(item => item.name === branch)
}

function branchNames(branch: string) {
  const configured = branchConfig(branch)
  return configured ? Array.from(new Set([branch, configured.key, configured.name])) : [branch]
}

function projectDataText(data: unknown, keys: string[]) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return ""
  const record = data as Record<string, unknown>
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return ""
}

function projectDetails(data: unknown): Record<string, string> {
  if (!data || typeof data !== "object" || Array.isArray(data)) return {}
  return Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([key, value]) => [
    key,
    typeof value === "string" ? value : value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value),
  ]))
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) {
    return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })
  }

  const params = new URL(request.url).searchParams
  const kind = params.get("kind") || ""
  const branch = user.branch || "General"
  const names = branchNames(branch)

  try {
    if (kind === "branch-context") {
      const governorates = isSystemAdministrator(user)
        ? Array.from(new Set(Object.values(BRANCHES).flatMap(item => item.key === "General" ? [] : item.provinces)))
        : (branchConfig(branch)?.provinces || [])
      if (!governorates.length) {
        return NextResponse.json({ error: "تعذر تحديد المحافظات المصرح بها لهذا الفرع." }, { status: 403 })
      }
      return NextResponse.json({ governorates, defaultGovernorate: governorates.length === 1 ? governorates[0] : "" })
    }

    if (kind === "locations") {
      const governorate = (params.get("governorate") || "").trim()
      const directorate = (params.get("directorate") || "").trim()
      const subDistrict = (params.get("subDistrict") || "").trim()
      const level = params.get("level") || "directorates"
      if (!governorate) return NextResponse.json({ error: "المحافظة مطلوبة." }, { status: 422 })
      const allowedGovernorates = branchConfig(branch)?.provinces || []
      if (!isSystemAdministrator(user) && !allowedGovernorates.includes(governorate)) {
        return NextResponse.json({ error: "لا تملك صلاحية الوصول إلى بيانات هذه المحافظة." }, { status: 403 })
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
        return NextResponse.json({ error: "مستوى الموقع أو تسلسله غير صحيح." }, { status: 422 })
      }
      return NextResponse.json({ items }, { headers: { "Cache-Control": "private, max-age=300" } })
    }

    if (kind === "categories") {
      const categories = await prisma.chmReferenceCategory.findMany({
        where: { active: true },
        select: { primaryCategory: true, subCategory: true, secondSubCategory: true },
        orderBy: [{ primaryCategory: "asc" }, { subCategory: "asc" }, { secondSubCategory: "asc" }],
      })
      return NextResponse.json({ categories }, { headers: { "Cache-Control": "private, max-age=300" } })
    }

    if (kind === "projects") {
      const number = (params.get("number") || "").trim()
      const name = (params.get("name") || params.get("q") || "").trim()
      const searchConditions = [
        ...(number ? [{ projectNumber: { contains: number, mode: "insensitive" as const } }] : []),
        ...(name ? [{ projectName: { contains: name, mode: "insensitive" as const } }] : []),
      ]
      const where = {
        active: true,
        ...(isSystemAdministrator(user)
          ? {}
          : { OR: [{ branch: { in: names } }, { branch: "" }] }),
        ...(searchConditions.length ? { AND: searchConditions } : {}),
      }
      const projects = await prisma.chmReferenceProject.findMany({
        where,
        select: { projectNumber: true, projectName: true, branch: true, data: true },
        orderBy: { projectNumber: "asc" },
        take: 1000,
      })
      const items = projects.map((project) => {
        const data = project.data && typeof project.data === "object" && !Array.isArray(project.data)
          ? project.data as Record<string, unknown>
          : {}
        return {
          id: project.projectNumber,
          name: project.projectName,
          branch: project.branch,
          officer: projectDataText(data, ["officer", "ضابط المشروع"]),
          sector: projectDataText(data, ["sector", "sectorMain", "القطاع", "القطاع الرئيسي"]),
          unit: projectDataText(data, ["unit", "الوحدة", "الوحده"]),
          funder: projectDataText(data, ["funder", "الممول"]),
          details: projectDetails(data.sourceColumns && typeof data.sourceColumns === "object" && !Array.isArray(data.sourceColumns)
            ? data.sourceColumns
            : data),
        }
      })
      return NextResponse.json({ items })
    }

    if (kind === "minutes") {
      const minutes = await prisma.boxOpeningMinute.findMany({
        where: isSystemAdministrator(user) ? {} : { branch: { in: names } },
        select: { id: true, minuteNumber: true, boxNumber: true, projectNumber: true, projectName: true },
        orderBy: { createdAt: "desc" },
        take: 500,
      })
      return NextResponse.json({ items: minutes })
    }

    return NextResponse.json({ error: "نوع البيانات المرجعية غير معروف." }, { status: 400 })
  } catch (error) {
    console.error("Reference data lookup failed", error)
    return NextResponse.json({ error: "تعذر جلب البيانات المرجعية من قاعدة البيانات." }, { status: 500 })
  }
}
