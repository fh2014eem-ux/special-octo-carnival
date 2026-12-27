# CHM-SFD — Central Intake and MIS Integration

Date: 2026-12-27
Work branch: `chm-operations-staged-workflow-2026-12-27`

## 1. Separate integration paths

### External operational intake
Public channels submit records to `POST /api/public/intake` (also available at `POST /api/intake/submissions`) using `x-chm-intake-key` and a unique `Idempotency-Key`. Project teams submit through `POST /api/integrations/team-submissions` using the separate `x-chm-team-key` secret; team submissions must declare source `TEAM`. Supported module identifiers:

- `OPERATIONS`
- `FIELD_ADMINISTRATION`
- `AWARENESS_REPORT`
- `BOX_OPENING_MINUTES`
- `MONITORING`
- `INVENTORY`

Supported source identifiers: `WASIL`, `GOOGLE_FORMS`, `PUBLIC_WEBSITE`, `TEAM`, `OTHER`.

The submission is staged as `RECEIVED`, with its JSON payload and uploaded files stored separately. Uploads are limited to 4 MB total per request to stay within the deployment platform request-body limit. The authenticated central intake page is `/intake`. The public complaint link `/complaints/new` now uses the same intake pipeline through the same-origin `POST /api/public/complaints` adapter; it uses a server-held integration key, derives the receiving branch from the selected governorate, and requires the project, full location hierarchy, phone, and complaint attachment. A safe public reference endpoint exposes only active project names/numbers and location choices needed by that form. Review decisions are:

- `RETURNED_FOR_COMPLETION` — return with a required note.
- `REJECTED` — reject with a required reason.
- `APPROVED_FOR_TRANSFER` — approved and awaiting a separate promotion action.
- `TRANSFERRED` — a module record was actually created and linked.

Do not treat approval as transfer. Transfer is a separate transaction and writes the target record ID/type back to the intake row.

### MIS reference synchronization
MIS calls `POST /api/integrations/mis/reference-sync` with `x-chm-mis-key`, a unique `batchId`, and project/location arrays. The operation upserts the central reference tables and records a separate `ChmMisSyncLog` row. Project status, completion/disbursement rates, project officers/managers, sector, funder, and other MIS attributes are preserved in the project's JSON data.

### Wasil reference access
Wasil reads current active references through `GET /api/integrations/wasil/reference?kind=all|projects|locations|categories` with `x-chm-wasil-key`. This endpoint is read-only, and each successful read is written to the central audit log. Wasil must not connect directly to MIS or write to the central reference tables.

### Tracking and notifications
- `GET /api/integrations/tracking/{submissionNumber}` exposes the submission's external status using the intake integration key; tracking lookups are written to the audit log.
- `GET /api/notifications` returns permission- and branch-scoped counts for pending external submissions, operation review items (including records returned to their originating data-entry user), and pending inventory requests. The header notification menu shows actual counts by intake module.

## 2. Promotion coverage

Implemented transfer targets:
- `FIELD_ADMINISTRATION` → `FieldAdministrationRecord`, aligned with the approved workbook sheet and preserving the full incoming payload; attachments are copied.
- `OPERATIONS` → `ComplaintOperation`, created with status `RECEIVED`; receipt attachments are copied.
- `AWARENESS_REPORT` → `FieldAwareness`; attachments are copied.
- `BOX_OPENING_MINUTES` → `BoxOpeningMinute`; requires an existing branch-scoped box and matching project; attachments are copied.
- `MONITORING` → `FieldMonitoringVisit`; attachments are copied.
- `INVENTORY` → `InventoryRequest`.

The field-administration target preserves the full workbook-aligned payload in addition to explicit searchable fields for project, branch, facilitator, activity status, dates, trainee/beneficiary totals, posters, brochures, and boxes.

## 3. Environment variables

Configure only through the deployment environment's secret manager:

- `CHM_PUBLIC_INTAKE_API_KEY`
- `CHM_TEAM_SUBMISSION_API_KEY`
- `CHM_MIS_INTEGRATION_API_KEY`
- `CHM_WASIL_REFERENCE_API_KEY`

Never commit their values or include them in logs or URLs.

## 4. Database changes

Three migrations are included:
- `20261227160000_external_submission_intake`
- `20261227163000_mis_reference_sync_log`
- `20261227170000_field_administration_intake`

They add external submissions, binary attachments, and MIS sync audit records. They have not been applied to any database. Review the SQL and take a backup before applying to a test database. Production application requires separate approval.

## 5. Release gates still required

- Run Prisma format/validate/generate, TypeScript typecheck, lint, and production build.
- Apply migrations to a disposable/test database and test rollback/recovery strategy.
- Exercise public intake authentication, idempotency, upload validation, branch isolation, reviewer permissions, and all supported promotions.
- Validate the field-administration field mapping against the approved operational workbook and exercise its promotion in Preview.
- Configure the four secrets in Preview before end-to-end channel testing.
- Do not merge to `main` or deploy Production without explicit approval.
