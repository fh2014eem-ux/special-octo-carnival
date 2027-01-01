import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"

const apiRoot = join(process.cwd(), "app", "api")
const exemptRoutes = new Set([
  join("auth", "[...all]", "route.ts"),
])

// These routes are intentionally public or machine-to-machine. Each has a
// route-specific guard checked below instead of a browser session.
const specialRouteChecks = new Map([
  ["public/intake/route.ts", source =>
    source.includes('from "@/app/api/intake/submissions/route"') && source.includes("POST")],
  ["public/complaints/route.ts", source =>
    source.includes("CHM_PUBLIC_INTAKE_API_KEY") &&
    source.includes('headers.set("x-chm-intake-key", key)') &&
    source.includes("receiveSubmission")],
  ["public/reference-data/route.ts", source =>
    source.includes("export async function GET") &&
    source.includes("chmReferenceLocation.findMany") &&
    source.includes("chmReferenceProject.findMany") &&
    !/export async function (POST|PATCH|PUT|DELETE)/.test(source)],
  ["integrations/team-submissions/route.ts", source =>
    source.includes('headers.set("x-chm-intake-channel", "TEAM")') &&
    source.includes("receiveSubmission")],
  ["integrations/mis/reference-sync/route.ts", source =>
    source.includes("CHM_MIS_INTEGRATION_API_KEY") &&
    source.includes("timingSafeEqual") &&
    source.includes("export async function POST")],
  ["integrations/wasil/reference/route.ts", source =>
    source.includes("CHM_WASIL_REFERENCE_API_KEY") &&
    source.includes("timingSafeEqual") &&
    source.includes("export async function GET")],
  ["integrations/tracking/[submissionNumber]/route.ts", source =>
    source.includes("CHM_PUBLIC_INTAKE_API_KEY") &&
    source.includes("timingSafeEqual") &&
    source.includes("export async function GET")],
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
  const normalizedPath = path.split(sep).join("/")
  const source = readFileSync(absolute, "utf8")
  const specialCheck = specialRouteChecks.get(normalizedPath)
  if (specialCheck) {
    if (!specialCheck(source)) failures.push(normalizedPath + " (route-specific public/integration guard)")
    continue
  }
  if (exemptRoutes.has(path)) continue
  if (!authMarkers.some((marker) => marker.test(source))) {
    failures.push(normalizedPath)
  }
}

const centralIntakePath = join(apiRoot, "intake", "submissions", "route.ts")
const centralIntake = readFileSync(centralIntakePath, "utf8")
if (
  !centralIntake.includes("CHM_PUBLIC_INTAKE_API_KEY") ||
  !centralIntake.includes("CHM_TEAM_SUBMISSION_API_KEY") ||
  !centralIntake.includes("timingSafeEqual") ||
  !centralIntake.includes("idempotency-key")
) {
  failures.push("intake/submissions/route.ts (external intake authentication and idempotency)")
}

const legacyComplaintsPath = join(apiRoot, "complaints", "route.ts")
const legacyComplaints = readFileSync(legacyComplaintsPath, "utf8")
if (!legacyComplaints.includes("status: 410") || !legacyComplaints.includes("/complaints/new")) {
  failures.push("complaints/route.ts (legacy direct public writes must remain disabled)")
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

const bulkRoutePath = join(apiRoot, "operations", "bulk", "route.ts")
const bulkRoute = readFileSync(bulkRoutePath, "utf8")
if (
  !bulkRoute.includes("export async function POST") ||
  !bulkRoute.includes("MAX_RECORDS = 25") ||
  !bulkRoute.includes("MAX_ATTACHMENTS = 10") ||
  !bulkRoute.includes('entryType: "GROUP"') ||
  !bulkRoute.includes("batchId")
) {
  failures.push("operations/bulk/route.ts (guarded batch intake limits and grouping)")
}

const operationRoutePath = join(apiRoot, "operations", "route.ts")
const operationRoute = readFileSync(operationRoutePath, "utf8")
if (
  !operationRoute.includes('form.getAll("attachments")') ||
  !operationRoute.includes("files.length > 10") ||
  !operationRoute.includes('entryType: payload.entryType === "GROUP" ? "جماعي" : "فردي"')
) {
  failures.push("operations/route.ts (per-operation attachment limit and intake type)")
}
if (failures.length) {
  console.error("Additional API requirements verification failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Bulk operation intake and attachment requirements verified.")

const awarenessRoutePath = join(apiRoot, "field-awareness", "route.ts")
const awarenessRoute = readFileSync(awarenessRoutePath, "utf8")
if (
  !awarenessRoute.includes("payload.boxes") ||
  !awarenessRoute.includes("normalizedBoxes") ||
  !awarenessRoute.includes("tx.fieldBox.create") ||
  !awarenessRoute.includes('boxes: { select: { id: true, boxNumber: true')
) {
  failures.push("field-awareness/route.ts (multiple individually linked boxes)")
}
if (failures.length) {
  console.error("Additional field-awareness requirements verification failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Multiple awareness-linked complaint boxes verified.")

const awarenessTransferPath = join(apiRoot, "intake", "submissions", "[id]", "transfer", "route.ts")
const awarenessTransfer = readFileSync(awarenessTransferPath, "utf8")
const awarenessTransferStart = awarenessTransfer.indexOf('if (submission.module === "AWARENESS_REPORT")')
const awarenessTransferEnd = awarenessTransfer.indexOf('if (submission.module === "BOX_OPENING_MINUTES")', awarenessTransferStart)
const awarenessTransferBlock = awarenessTransferStart >= 0 && awarenessTransferEnd > awarenessTransferStart
  ? awarenessTransfer.slice(awarenessTransferStart, awarenessTransferEnd)
  : ""
if (
  !awarenessTransferBlock.includes("files: submission.attachments.length ? { create:") ||
  awarenessTransferBlock.includes("fieldAwarenessAttachment.createMany")
) {
  failures.push("intake/submissions/[id]/transfer/route.ts (awareness attachments must be created exactly once)")
}

const monitoringRoutePath = join(apiRoot, "field-monitoring", "route.ts")
const monitoringRoute = readFileSync(monitoringRoutePath, "utf8")
if (
  !monitoringRoute.includes('bytes.subarray(0, 5).toString("ascii") === "%PDF-"') ||
  !monitoringRoute.includes("bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff") ||
  !monitoringRoute.includes("bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))") ||
  !monitoringRoute.includes("fileContent: attachmentContents.get(file)!")
) {
  failures.push("field-monitoring/route.ts (attachment content signatures must be verified before persistence)")
}

if (!awarenessRoute.includes("boxCount: requestedBoxCount")) {
  failures.push("field-awareness/route.ts (persisted boxCount must match normalized box records)")
}

if (failures.length) {
  console.error("Intake remediation regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Intake remediation regression checks passed: single awareness attachment write, normalized box count, and monitoring file signatures.")


const externalReviewPath = join(apiRoot, "intake", "submissions", "[id]", "route.ts")
const externalReview = readFileSync(externalReviewPath, "utf8")
const reviewableStateGuard = 'status: { in: ["RECEIVED", "RETURNED_FOR_COMPLETION"] }'
const conditionalReviewWrites = externalReview.split(reviewableStateGuard).length - 1
if (
  !externalReview.includes("tx.externalSubmission.updateMany") ||
  conditionalReviewWrites !== 2 ||
  !externalReview.includes("if (claim.count !== 1) return null") ||
  !externalReview.includes("تغيرت حالة المدخل أثناء المراجعة") ||
  !externalReview.includes("تغيرت حالة المدخل أثناء التعديل")
) {
  failures.push("intake/submissions/[id]/route.ts (review and edit transitions must be atomic)")
}

const transferRoutePath = join(apiRoot, "intake", "submissions", "[id]", "transfer", "route.ts")
const transferRoute = readFileSync(transferRoutePath, "utf8")
const transferClaims = transferRoute.split('where: { id, status: "APPROVED_FOR_TRANSFER" }').length - 1
if (
  transferClaims !== 6 ||
  !transferRoute.includes("class TransferConflictError") ||
  !transferRoute.includes("تم ترحيل المدخل مسبقاً")
) {
  failures.push("intake/submissions/[id]/transfer/route.ts (all six transfer paths must atomically claim approved submissions)")
}
if (failures.length) {
  console.error("External intake concurrency regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("External intake concurrency checks passed: review/edit transitions and all six transfer paths are atomic.")

const operationWorkflowPath = join(apiRoot, "operations", "[id]", "workflow", "route.ts")
const operationWorkflow = readFileSync(operationWorkflowPath, "utf8")
if (
  !operationWorkflow.includes("tx.complaintOperation.updateMany") ||
  !operationWorkflow.includes("additionalData: operation.additionalData") ||
  !operationWorkflow.includes("if (claim.count !== 1)") ||
  !operationWorkflow.includes("تغيرت حالة العملية أثناء المراجعة")
) {
  failures.push("operations/[id]/workflow/route.ts (workflow transitions must use compare-and-swap)")
}
if (failures.length) {
  console.error("Operation workflow concurrency regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Operation workflow concurrency check passed: review transitions use compare-and-swap.")

const branchReviewPath = join(apiRoot, "operations", "[id]", "review", "route.ts")
const branchReview = readFileSync(branchReviewPath, "utf8")
if (
  !branchReview.includes("tx.complaintOperation.updateMany") ||
  !branchReview.includes("additionalData: existing.additionalData") ||
  !branchReview.includes('throw new Error("CONCURRENT_CHANGE")') ||
  !branchReview.includes("تغيرت بيانات العملية أثناء المراجعة")
) {
  failures.push("operations/[id]/review/route.ts (branch review must use compare-and-swap)")
}
if (failures.length) {
  console.error("Branch review concurrency regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Branch review concurrency check passed: review transitions use compare-and-swap.")

const referralReviewPath = join(apiRoot, "operations", "[id]", "referrals", "[referralId]", "route.ts")
const referralReview = readFileSync(referralReviewPath, "utf8")
if (
  !referralReview.includes("tx.complaintReferral.updateMany") ||
  !referralReview.includes("updatedAt: existing.updatedAt") ||
  !referralReview.includes("if (claim.count !== 1) return null") ||
  !referralReview.includes("تغيرت بيانات الإحالة أثناء التحديث")
) {
  failures.push("operations/[id]/referrals/[referralId]/route.ts (referral review must use compare-and-swap)")
}
const referralInboxPath = join(apiRoot, "referrals", "inbox", "route.ts")
const referralInbox = readFileSync(referralInboxPath, "utf8")
if (
  !referralInbox.includes('where: { id: referral.id, status: "PENDING" }') ||
  !referralInbox.includes("tx.complaintReferral.updateMany") ||
  !referralInbox.includes("if (claim.count !== 1) return null")
) {
  failures.push("referrals/inbox/route.ts (recipient response must atomically claim pending referral)")
}
if (failures.length) {
  console.error("Referral concurrency regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Referral concurrency checks passed: updates use conditional claims.")

const draftCorrectionPath = join(apiRoot, "operations", "[id]", "draft", "route.ts")
const draftCorrection = readFileSync(draftCorrectionPath, "utf8")
if (
  !draftCorrection.includes("tx.complaintOperation.updateMany") ||
  !draftCorrection.includes("updatedAt: existing.updatedAt") ||
  !draftCorrection.includes('throw new Error("CONCURRENT_CHANGE")') ||
  !draftCorrection.includes("تغيرت العملية أثناء التصحيح")
) {
  failures.push("operations/[id]/draft/route.ts (correction resubmission must use compare-and-swap)")
}
const respondentPath = join(apiRoot, "operations", "[id]", "referrals", "[referralId]", "respondents", "route.ts")
const respondentRoute = readFileSync(respondentPath, "utf8")
if (
  !respondentRoute.includes("tx.complaintReferralRespondent.updateMany") ||
  !respondentRoute.includes("active: existing.active") ||
  !respondentRoute.includes("updatedAt: existing.updatedAt") ||
  !respondentRoute.includes("تغير تكليف المعني أثناء التحديث")
) {
  failures.push("operations/[id]/referrals/[referralId]/respondents/route.ts (respondent updates must use compare-and-swap)")
}
if (failures.length) {
  console.error("Workflow/referral concurrency regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Workflow/referral concurrency checks passed: correction and respondent updates are conditional.")


const processingUpdatePath = join(apiRoot, "operations", "[id]", "route.ts")
const processingUpdateRoute = readFileSync(processingUpdatePath, "utf8")
if (
  !processingUpdateRoute.includes("Prisma.ComplaintOperationUpdateManyMutationInput") ||
  !processingUpdateRoute.includes("tx.complaintOperation.updateMany") ||
  !processingUpdateRoute.includes("updatedAt: existing.updatedAt") ||
  !processingUpdateRoute.includes("additionalData: existing.additionalData") ||
  !processingUpdateRoute.includes("if (claimed.count !== 1) return null") ||
  !processingUpdateRoute.includes("تغيرت بيانات العملية بواسطة مستخدم آخر")
) {
  failures.push("operations/[id]/route.ts (processing updates and closing attachments must be protected against concurrent edits)")
}
if (failures.length) {
  console.error("Processing update concurrency regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Processing update concurrency check passed: operation edits and closing attachment writes use compare-and-swap.")

const repeatedAwarenessApiPath = join(apiRoot, "field-awareness", "route.ts")
const repeatedAwarenessApi = readFileSync(repeatedAwarenessApiPath, "utf8")
if (
  !repeatedAwarenessApi.includes("invalidSessionCount") ||
  !repeatedAwarenessApi.includes("value < 0") ||
  !repeatedAwarenessApi.includes("يجب أن يكون عدد الذكور وعدد الإناث")
) {
  failures.push("field-awareness/route.ts (negative or invalid repeated male/female counts must be rejected)")
}
const repeatedAwarenessFormPath = join(process.cwd(), "app", "(main)", "field-activities", "components", "FieldFormContent.tsx")
const repeatedAwarenessForm = readFileSync(repeatedAwarenessFormPath, "utf8")
if (
  !repeatedAwarenessForm.includes('type="number" min="0" step="1" inputMode="numeric" value={s.males}') ||
  !repeatedAwarenessForm.includes('type="number" min="0" step="1" inputMode="numeric" value={s.females}') ||
  !repeatedAwarenessForm.includes("setRepeatedSessions(current => current.map((session, index) => index === idx ? { ...session, males:") ||
  !repeatedAwarenessForm.includes("setRepeatedSessions(current => current.map((session, index) => index === idx ? { ...session, females:")
) {
  failures.push("field-activities/components/FieldFormContent.tsx (repeated awareness male/female counts must be independently editable, non-negative, and updated immutably)")
}
if (failures.length) {
  console.error("Repeated awareness beneficiary regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Repeated awareness beneficiary check passed: male and female counts remain separately editable and non-negative.")

const projectTeamPath = join(apiRoot, "project-team", "route.ts")
const projectTeamRoute = readFileSync(projectTeamPath, "utf8")
if (
  !projectTeamRoute.includes("projectTeamAssignment.findMany") ||
  !projectTeamRoute.includes("projectNumber, active: true") ||
  !projectTeamRoute.includes("branchNames(user.branch")
) {
  failures.push("project-team/route.ts (project team lookup must be active-member and branch scoped)")
}
const projectTeamImportPath = join(apiRoot, "project-team", "import", "route.ts")
const projectTeamImport = readFileSync(projectTeamImportPath, "utf8")
if (
  !projectTeamImport.includes("projectTeamImportBatch.create") ||
  !projectTeamImport.includes("validationErrors") ||
  !projectTeamImport.includes("projectTeamAssignment.update") ||
  !projectTeamImport.includes('sourceSystem = "manual_excel"') ||
  projectTeamImport.includes("projectTeamAssignment.deleteMany")
) {
  failures.push("project-team/import/route.ts (manual team import must be validated, batch logged, and non-destructive)")
}
const projectPermissionPath = join(apiRoot, "intake", "project-permissions", "route.ts")
const projectPermissionRoute = readFileSync(projectPermissionPath, "utf8")
if (
  !projectPermissionRoute.includes('status: "PENDING"') ||
  !projectPermissionRoute.includes("projectTeamAssignment.findFirst") ||
  !projectPermissionRoute.includes("tx.projectPermissionRequest.updateMany") ||
  !projectPermissionRoute.includes('decision === "APPROVE" ? "APPROVED" : "REJECTED"') ||
  !projectPermissionRoute.includes("activatedAt: decision === \"APPROVE\"") ||
  !projectPermissionRoute.includes("projectPermissionRequestEvent.create") ||
  !projectPermissionRoute.includes("تعذر الاعتماد: عضوية المستفيد")
) {
  failures.push("intake/project-permissions/route.ts (mobile permission grants must pass central approval and be audited)")
}
const mobilePermissionsPath = join(apiRoot, "mobile", "permissions", "route.ts")
const mobilePermissions = readFileSync(mobilePermissionsPath, "utf8")
if (
  !mobilePermissions.includes('status: "APPROVED"') ||
  !mobilePermissions.includes("activatedAt: { not: null }") ||
  !mobilePermissions.includes("teamAssignments: { some: { userId: user.id, active: true } }")
) {
  failures.push("mobile/permissions/route.ts (mobile access must read approved and activated grants only)")
}
const boxRoutePath = join(apiRoot, "complaint-boxes", "route.ts")
const boxRoute = readFileSync(boxRoutePath, "utf8")
if (
  !boxRoute.includes("projectTeamSnapshot") ||
  !boxRoute.includes("INVALID_PROJECT_TEAM") ||
  !boxRoute.includes("governorate: projectDataText")
) {
  failures.push("complaint-boxes/route.ts (box and minute records must validate and snapshot project team membership)")
}
const boxExportPath = join(apiRoot, "complaint-boxes", "export", "route.ts")
const boxExport = readFileSync(boxExportPath, "utf8")
if (
  !boxExport.includes("XLSX.write") ||
  !boxExport.includes("projectTeamSnapshot") ||
  !boxExport.includes("branchScope") ||
  !boxExport.includes("delayStatusValue")
) {
  failures.push("complaint-boxes/export/route.ts (filtered Excel export must include team snapshots and branch scope)")
}
if (failures.length) {
  console.error("Project team and complaint box regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Project team, central mobile permission, and complaint box export regression checks passed.")


const boxStatusRoute = readFileSync(boxRoutePath, "utf8")
const boxManagementPath = join(process.cwd(), "components", "complaint-boxes", "management.tsx")
const boxManagement = readFileSync(boxManagementPath, "utf8")
const boxExportRoute = readFileSync(boxExportPath, "utf8")
if (
  !boxStatusRoute.includes('new Set(["يعمل", "متوقف مؤقتاً", "لم تُركّب"])') ||
  !boxStatusRoute.includes("notInstalledReason") ||
  !boxManagement.includes('value="لم تُركّب"') ||
  !boxManagement.includes("setBoxStatus") ||
  !boxExportRoute.includes('"سبب عدم التركيب"')
) {
  failures.push("complaint-boxes status workflow (operating, paused, and not-installed states must validate, display, and export consistently)")
}
if (failures.length) {
  console.error("Complaint box status regression checks failed:")
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log("Complaint box status workflow verified: operating, paused, and not-installed records are supported.")
