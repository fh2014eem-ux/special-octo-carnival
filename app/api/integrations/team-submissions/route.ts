import { POST as receiveSubmission } from "@/app/api/intake/submissions/route"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const headers = new Headers(request.headers)
  headers.set("x-chm-intake-channel", "TEAM")
  return receiveSubmission(new Request(request, { headers }))
}
