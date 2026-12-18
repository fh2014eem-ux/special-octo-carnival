# CHM-SFD Runtime and Data-Source Audit — 2026-12-18

## Scope and safety

- Repository: `fh2014eem-ux/special-octo-carnival`
- Work branch: `chm-ui-implementation-pass1-2026-12-17`
- Audited source revision: `7f2495297f34c36708c9ae0895831ca2d35d9bf1`
- This audit is read-only apart from adding this document.
- No production database, original Neon test branch, Vercel deployment, or `main` branch was changed.

## Confirmed automated validation

GitHub Actions run `50243957143` completed successfully on the audited revision. Its steps passed:
1. Install locked dependencies.
2. Validate Prisma schema.
3. Generate Prisma Client.
4. Static API route authentication-guard check.
5. TypeScript check.
6. Next.js production build.

Run URL: https://github.com/fh2014eem-ux/special-octo-carnival/actions/runs/50243957143

The API route guard script is a static source check; it is not a substitute for HTTP authorization tests against a running application.

## Data-source findings

### API-backed screens confirmed by source inspection

The following pages call server API routes rather than using the legacy Store directly for their primary operations:

| Screen | Observed server route |
|---|---|
| Operations list | `GET /api/complaints` |
| New operation | `GET /api/reference-data`, `POST /api/operations` |
| Field awareness | `GET/POST /api/field-awareness` |
| Complaint boxes | `GET/POST /api/complaint-boxes` |
| Inventory | `GET/POST /api/inventory` and dedicated decision/receive/issue routes |
| Field monitoring | `GET/POST /api/field-monitoring` |
| Users | `GET /api/users` |

These source observations do not prove runtime success; HTTP tests are still required.

### Legacy browser Store remains active

`lib/store-context.tsx` still:
- Initializes operational collections from `lib/data/seed`.
- Hydrates them from `localStorage` key `sfd-complaints-v1`.
- Persists the collections back to browser `localStorage`.
- Implements legacy mutation actions by updating React state; those actions are not server API mutations in this provider.
- Is still consumed by at least `components/main-dashboard-page.tsx`.

This creates a split-source risk: API-backed screens can show current PostgreSQL data while Store-backed dashboard/legacy screens can show browser-local seed or stale data. The legacy Store must not be treated as an authoritative system-wide data source.

The existing `scripts/verify-project.mjs` already emits a warning when it detects this persistence behavior. The warning is still valid and is not a build failure.

## Important remaining work

1. Inventory every remaining `useStore()` consumer and classify whether it is a live operational screen, dashboard summary, or obsolete/unused component.
2. Replace live operational reads and writes with the corresponding authenticated API contracts; avoid a blind global replacement because the legacy Store's TypeScript models differ from Prisma/API DTOs.
3. Rebuild dashboard KPIs and lists from authorized server endpoints or dedicated aggregate endpoints so the dashboard does not read seed/localStorage data.
4. Only after consumers are migrated, remove operational localStorage persistence and seed fallback from the production path. Keep seed data strictly for isolated development/test fixtures.
5. Add HTTP integration tests for unauthenticated, wrong-role, cross-branch, valid branch, administrator, and public intake behavior.
6. Run migrations through a clean, disposable Neon test branch with Prisma's official migration mechanism. Do not replay DDL on the existing full-runtime test branch: its tables were created by direct SQL and are not recorded in `_prisma_migrations`.
7. Read and dry-run both current Excel files, compare row counts and keys with reference tables, then import only after reconciliation. Google Drive connector was not available at the time of this audit.
8. Complete local Windows validation with a local PostgreSQL instance and the supplied `verify:local` script.

## Excel import safeguards

The reference-import API supports manual multipart XLSX/CSV upload and a dry-run mode. It currently enforces a 4 MiB file/body limit. A successful dry run validates parsing and reports sample rows without modifying reference tables. Real import deactivates existing active rows before upserting the supplied records within a transaction. Therefore:
- Run dry-run for both files first.
- Verify the complete expected row set and duplicate/key handling.
- Do not perform a real import until the files are read and reconciled.
- The current two Drive files have not been read or imported in this environment.


## Operating workbook snapshot inspected

A Library-backed workbook snapshot named `CHM_SFD_قالب قاعدة التشغيل المحدث26 نوفمبر.xlsx` was materialized and inspected locally. This is a saved 26 November snapshot, **not proof that the latest live Google Drive files were read**.

Observed workbook structure: 33 worksheets. The three reference worksheets contain:
- `مرجع_المواقع`: 17,014 data rows; 17,004 unique four-level location combinations (10 duplicate rows).
- `مرجع_المشاريع`: 491 data rows; 490 distinct project numbers and one row without a project number/name.
- `مرجع_التصنيفات`: 159 data rows; 158 unique three-level combinations, one duplicate row, and 10 main categories including `عدالة التدخلات`.

The project reference worksheet has 111 columns. The previous import parser preserved only a subset of those columns. The import implementation has now been extended to preserve every non-empty source column in a `sourceColumns` JSON object, and the authenticated reference-data response exposes that detail map to the UI. The project picker now displays all non-empty imported project fields in an expandable details section.

The classification worksheet was inspected for comparison only. The approved classification source remains the reviewed Word reference, so this Excel sheet is not treated as an import source and the reference-import endpoint intentionally continues to accept only `locations` and `projects`.

**No reference rows have been imported or replaced as part of this workbook inspection.** Existing active category count on the isolated Neon runtime branch was 191, which differs from the 158 unique triples in this saved workbook snapshot. This reinforces the need to preserve the authoritative Word source and not replace active categories using this workbook.


## Follow-up implementation validation

- Project import now stores all 111 source columns in the project JSON snapshot instead of discarding fields outside the initial display subset.
- The authenticated project reference API returns the preserved source-column map, and the project picker provides an expandable view of all non-empty imported fields.
- The approved Word classification reference remains authoritative; no Excel classification replacement path was added.
- GitHub Actions run `50245144678` passed on code revision `fef7dec0df93828037ec2c947fd7678a20c2a84c`, including dependency install, Prisma validation/client generation, API route static guard check, TypeScript, and production build.
- The audit-document-only commit after that code revision does not change runtime code.



## Extended isolated HTTP validation

GitHub Actions run `50246117389` completed successfully on code revision `c96e5899f6448c125f362149e3d05b44a02e50b5`. The workflow now starts a disposable PostgreSQL 16 service inside the GitHub runner, applies the Prisma schema with `prisma db push` to that CI-only database, builds the production app, and runs HTTP smoke checks. All steps passed:
- dependency installation, Prisma validation and client generation;
- disposable CI PostgreSQL schema preparation;
- static authentication-guard scan of 29 API route files;
- TypeScript check and Next.js production build;
- HTTP `GET /` returns 200;
- unauthenticated `GET /api/complaints` and `GET /api/reference-data?kind=categories` return 401;
- public complaint intake returns 503 when no intake branch is configured (fail-closed behavior).

This is an isolated CI test only. It did not connect to or modify Neon, Vercel, or production data. It does not yet test valid user sessions, branch isolation, or successful complaint creation.

## Project workbook header mismatch protection

The 26 November operating-workbook snapshot has a 111-column `مرجع_المشاريع` sheet with fields such as project number, project name, English name, project officer, sectors, branch, and funder. A separate older bundled workbook copy showed a suspicious mismatch: values resembling branch names appeared under the `اسم المشروع بالعربي` header while the explicit `الفرع` column was mostly empty. The import parser now detects this pattern and rejects the file before any write, instead of silently saving a branch name as the project name. This safeguard is defensive; it does not certify the current Drive workbook or authorize an import.

## Prisma migration-chain limitation

The repository currently has four dated incremental migration folders and no initial baseline migration. At least the referrals migration depends on the pre-existing `ComplaintOperation` table, and the field-awareness attachment migration depends on `FieldAwareness`. Therefore `prisma migrate deploy` against a completely empty PostgreSQL database is not yet a valid clean-install test. The existing Neon runtime test branch also has these objects from direct SQL and has no matching `_prisma_migrations` history, so replaying the incremental migrations there would risk duplicate-object errors. A safe migration baseline/reconciliation plan is required before official migration deployment is tested.

## Release decision

The source revision passes CI build/static checks, but the application is **not yet release-ready**. Remaining blockers include legacy Store consumers, HTTP/runtime authorization testing, official migration-path validation, current Excel reconciliation/import, and a successful local Windows run. No final ZIP or Vercel deployment should be produced until these blockers are cleared.


## Legacy Store consumer inventory — 18 December 2026

The successful workflow run `50246506428` executed `pnpm run audit:store-consumers` and reported 18 source references. These are references, not 18 distinct active user journeys; four are duplicated under the nested `components/components/` tree.

| Source path | Store usage | Migration classification |
|---|---|---|
| `components/main-dashboard-page.tsx` | `isAdmin` only | Dashboard data already comes from authenticated `GET /api/complaints`; retain identity/role bridge temporarily, then replace with server-provided shell context. |
| `app/(main)/alerts/page.tsx` | `scopedOperations` | Migrated in commit `8571f7476a39e412db6bd497681c999a80db9d5a` to authenticated `GET /api/complaints`; added loading/error states so API failure is not presented as zero alerts. |
| `components/operations/operation-form.tsx` | `addOperation`, `branchName` | Legacy form writes only to browser Store. Do not confuse it with active `app/(main)/operations/new/page.tsx`, which posts through the authenticated multipart `POST /api/operations` route. Confirm imports/routes before removal. |
| `components/operations/processing-panel.tsx` | `responders` | The processing and closure mutations already call `PATCH /api/operations/[id]`; only the responder options still come from Store. Replace with a branch-scoped authenticated reference endpoint. |
| `components/app-shell.tsx` | `isAdmin`, `currentUser`, `logout`, `ready`, `branchName` | Authentication/session and navigation bridge. It currently derives identity from Better Auth session via StoreProvider; do not remove until the shell consumes an equivalent server-authenticated context. |
| `components/login-screen.tsx` | `login` | Login delegates to Better Auth username sign-in through StoreProvider. Keep until login UI is moved directly to the approved auth client/server flow. |
| `components/components/app-shell.tsx` | Same shell identity fields | Nested duplicate tree; code-search found no direct import path references at audit time. Treat as candidate legacy duplicate, not safe to delete until complete route/import graph check. |
| `components/components/login-screen.tsx` | `login` | Nested duplicate; no direct import path references found by code search at audit time. |
| `components/components/operations/operation-form.tsx` | `addOperation`, `branchName` | Nested legacy form; no direct import path references found by code search at audit time. |
| `components/components/operations/processing-panel.tsx` | `updateOperation`, `responders` | Nested legacy panel; no direct import path references found by code search at audit time. |
| `lib/store-context.tsx` | Provider and hook implementation | Still seeds operational collections, hydrates/persists `sfd-complaints-v1` localStorage, and exposes local-only mutation actions. Do not remove until all consumers are migrated. |
| `lib/store.ts`, `lib/store.tsx` | Re-exports | Compatibility aliases; remove only after all imports are migrated. |

### Verified follow-up change

- `app/(main)/alerts/page.tsx` now loads records from the authenticated, branch-scoped complaints API instead of the browser Store.
- The alert view uses API statuses (`NEW`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`, `REJECTED`) and reports request failures explicitly.
- The active new-operation page is `app/(main)/operations/new/page.tsx`; it already uses authenticated reference-data requests and `POST /api/operations`. The similarly named legacy component under `components/operations/` is not the active route's form.
- Code search returned 0 direct references to the nested `components/components/` path at this audit point. This is evidence for further cleanup review, not authorization to delete them.
- GitHub Actions run `50247036331` was queued after the alerts migration commit; its build and typecheck outcome must be checked before considering the change validated.

### Next migration order

1. Resolve the responder lookup contract and move the processing panel's options to a branch-scoped API.
2. Confirm route/import graph and remove or quarantine duplicate nested components only after no runtime imports remain.
3. Migrate shell identity/role reads off StoreProvider while retaining Better Auth session enforcement.
4. Remove legacy operation-form and mutation consumers after confirming they are unused or replacing any active caller.
5. Only then remove operational seed/localStorage persistence from StoreProvider; keep localStorage for non-sensitive UI preferences only.
