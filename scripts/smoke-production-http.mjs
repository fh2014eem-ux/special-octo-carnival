import { spawn } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"

const port = Number(process.env.CHM_SMOKE_PORT || 3197)
const baseUrl = `http://127.0.0.1:${port}`
const nextBin = "node_modules/next/dist/bin/next"
const child = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
  env: { ...process.env, NODE_ENV: "production", CHM_PUBLIC_INTAKE_BRANCH: "" },
  stdio: ["ignore", "pipe", "pipe"],
})
let output = ""
child.stdout.on("data", chunk => { output += chunk.toString() })
child.stderr.on("data", chunk => { output += chunk.toString() })

async function waitForServer() {
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Next.js server exited early.\n${output}`)
    try {
      const response = await fetch(`${baseUrl}/api/complaints`, { signal: AbortSignal.timeout(1500) })
      return response
    } catch {
      await delay(500)
    }
  }
  throw new Error(`Next.js server did not become ready.\n${output}`)
}

try {
  const complaintsGet = await waitForServer()
  if (complaintsGet.status !== 401) throw new Error(`GET /api/complaints expected 401, received ${complaintsGet.status}`)

  const referenceGet = await fetch(`${baseUrl}/api/reference-data?kind=categories`)
  if (referenceGet.status !== 401) throw new Error(`GET /api/reference-data expected 401, received ${referenceGet.status}`)

  const publicIntake = await fetch(`${baseUrl}/api/complaints`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "اختبار تشغيل آلي",
      description: "طلب تحقق آلي من إغلاق استقبال الشكاوى عند غياب إعداد الفرع.",
      category: "مالية",
      citizenName: "اختبار آلي",
      priority: "MEDIUM",
    }),
  })
  if (publicIntake.status !== 503) throw new Error(`Public intake without a configured branch expected fail-closed 503, received ${publicIntake.status}`)

  console.log("Production HTTP smoke checks passed: protected complaints/reference routes return 401; public intake fails closed with 503 when no intake branch is configured.")
} catch (error) {
  console.error(error)
  console.error(output)
  process.exitCode = 1
} finally {
  child.kill("SIGTERM")
  await Promise.race([new Promise(resolve => child.once("exit", resolve)), delay(5000)])
  if (child.exitCode === null) child.kill("SIGKILL")
}