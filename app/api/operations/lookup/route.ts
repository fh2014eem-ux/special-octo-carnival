import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthenticatedUser, isSystemAdministrator } from "@/lib/server/auth-guard"
import { BRANCHES } from "@/lib/data/constants"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function branchNames(branch: string) {
  const configured = BRANCHES[branch as keyof typeof BRANCHES] || Object.values(BRANCHES).find(item => item.name === branch)
  return configured ? [configured.key, configured.name] : [branch]
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser()
  if (!user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 })
  if (!isSystemAdministrator(user) && !user.branch) return NextResponse.json({ error: "لا يوجد فرع مرتبط بالحساب." }, { status: 403 })

  const query = new URL(request.url).searchParams.get("q")?.trim() || ""
  if (query.length < 2) return NextResponse.json({ items: [] })

  try {
    const items = await prisma.complaintOperation.findMany({
      where: {
        ...(isSystemAdministrator(user) ? {} : { branch: { in: branchNames(user.branch || "") } }),
        OR: [
          { operationNumber: { contains: query, mode: "insensitive" } },
          { applicantName: { contains: query, mode: "insensitive" } },
          { phone: { contains: query } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true, operationNumber: true, applicantName: true, phone: true,
        governorate: true, directorate: true, subDistrict: true, villageOrNeighborhood: true,
        projectNumber: true, projectName: true, subject: true, type: true, createdAt: true,
      },
    })
    return NextResponse.json({ items })
  } catch (error) {
    console.error("Operation parent lookup failed", error)
    return NextResponse.json({ error: "تعذر البحث عن العملية الرئيسة." }, { status: 500 })
  }
}
