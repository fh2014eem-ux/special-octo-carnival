import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"

const apiRoot = join(process.cwd(), "app", "api")
const exemptRoutes = new Set([
  join("auth", "[...all]", "route.ts"),
])
const authMarkers = [
  /getAuthenticatedUser\s*\(/,
  /auth\.api\.getSession\s*\(/,
]

function collectRoutes(directory) {
  const routes = []
  for (const entry of readdirSync(directory)) {
    const absolute = join(directory, entry)
    if (statSync(absolute).isDirectory()) routes.push(...collectRoutes(absolute))
    else if (entry === "route.ts") routes.push(absolute)
  }
  return routes
}

const failures = []
const routes = collectRoutes(apiRoot)

for (const absolute of routes) {
  const path = relative(apiRoot, absolute)
  if (exemptRoutes.has(path)) continue

  const source = readFileSync(absolute, "utf8")
  if (!authMarkers.some((marker) => marker.test(source))) {
    failures.push(path.split(sep).join("/"))
  }
}

const publicIntakePath = join(apiRoot, "complaints", "route.ts")
const publicIntake = readFileSync(publicIntakePath, "utf8")
if (
  !publicIntake.includes("POST remains the public beneficiary intake endpoint") ||
  !publicIntake.includes("CHM_PUBLIC_INTAKE_BRANCH") ||
  !publicIntake.includes("استقبال الشكاوى العامة غير مهيأ بعد")
) {
  failures.push("complaints/route.ts (public intake safeguards)")
}

if (failures.length) {
  console.error("API route authentication guard verification failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}

console.log(`API route guard static check passed: ${routes.length} route files scanned; auth handler and documented public intake handled explicitly.`)

const authRoutePath = join(apiRoot, "auth", "[...all]", "route.ts")
const authRoute = readFileSync(authRoutePath, "utf8")
if (
  !authRoute.includes('pathname.endsWith("/sign-up/email")') ||
  !authRoute.includes("التسجيل الذاتي غير متاح")
) {
  failures.push("auth/[...all]/route.ts (public self-registration must stay blocked)")
}

const usersRoutePath = join(apiRoot, "users", "route.ts")
const usersRoute = readFileSync(usersRoutePath, "utf8")
if (
  !usersRoute.includes("export async function POST") ||
  !usersRoute.includes("auth.api.signUpEmail") ||
  !usersRoute.includes("const branch = systemAdmin ? requestedBranch : user.branch!") ||
  !usersRoute.includes("const role = systemAdmin ? requestedRole : DATA_ENTRY_ROLE") ||
  !usersRoute.includes('action: "USER_ACCOUNT_CREATED"')
) {
  failures.push("users/route.ts (guarded account provisioning and branch scope)")
}
