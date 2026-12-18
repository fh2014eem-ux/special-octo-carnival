# CHM-SFD — Implementation audit and next repair pass

Date: 2026-12-19  
Target branch: `chm-ui-implementation-pass1-2026-12-17`  
Scope: read-only source review; no database, Neon, Vercel Production, or `main` changes.

## Confirmed source findings

### 1. Better Auth / database schema alignment

- `lib/auth.ts` configures Better Auth with the PostgreSQL `pool` exported by `lib/db/index.ts` and enables the `username()` plugin.
- `lib/db/schema.ts` defines the Better Auth `user` table without the plugin fields `username` and `displayUsername`, and without the application's additional user fields `role`, `branch`, and `active`.
- `prisma/schema.prisma` does define those five fields on `User`.
- This is a confirmed source-level schema drift. It is not, by itself, proof that the live PostgreSQL database is missing those columns. Before any schema change, inspect the Preview/test database catalog read-only and compare it with both ORM declarations.
- The current runtime passes a raw `pg.Pool` to Better Auth, while the Drizzle `db` export is not passed to Better Auth. Keep this distinction explicit; changing the Drizzle schema alone will not repair a missing column in PostgreSQL.
- No migration, `db:push`, or production write is authorized by this audit.

### 2. Sidebar contains placeholder identity and counters

- `components/dashboard/app-sidebar.tsx` displays a hard-coded user identity (`المشرف العام`, `admin@complaints.org`) and fixed numeric badges (`5`, `2`).
- These values must not be presented as authenticated user details or live counts. Replace them with the actual server/session user and database-derived counts, or omit them when unavailable.
- The sidebar currently has no sign-out control. Add sign-out through the project's actual Better Auth client/session flow; do not invent a route or rely on a client-only visual logout.

### 3. Field-awareness form contains demonstration defaults

- `app/(main)/field-activities/page.tsx` initializes several fields with example people, telephone numbers, dates, places, quantities, and sample session/team/committee rows.
- These are demonstration values and can be accidentally submitted as operational records. Replace sample records and sample dates/names with empty initial values and explicit user entry. Retain legitimate structural defaults only where they cannot be mistaken for real data.
- Preserve draft storage only as a browser-local draft; final records must continue to be saved through the protected API.

### 4. Field monitoring form is incomplete

- `app/(main)/monitoring/page.tsx` currently captures one date, location, team/officer, and result. It does not expose a visit date range, visit objective, or report/image attachments as required by the approved workflow.
- Extend the form and API contract together. Do not add UI-only fields that are not persisted.

### 5. Complaint-box screen still exposes broad search

- `app/(main)/complaint-boxes/page.tsx` has a shared search field labelled for box/minute/project. The approved requirement is to remove general search from the complaint-box and opening-minute pages.
- Remove it only after confirming the intended targeted filters and preserving the ability to select a registered box for an opening minute.
- The minute selection summary should explicitly show source type and box count; the current summary only shows box number and project.

## Required repair order

1. Read the current branch head and inspect the matching API handlers and Prisma models for auth, field-awareness, monitoring, boxes, and opening minutes.
2. Perform read-only catalog checks against the isolated Preview/test database. Confirm the actual `user` table columns and Better Auth username plugin schema before deciding whether code or a migration is needed.
3. Align the Drizzle declaration with the actual persisted auth schema, or remove unused duplicate declarations only after checking all imports. Do not assume this alone fixes database validation.
4. Replace placeholder sidebar identity/counts and wire sign-out to the established Better Auth client/session API.
5. Remove demonstration records/defaults from the field-awareness form.
6. Extend monitoring persistence and API validation for visit range, team, objective, report, and attachments.
7. Update field-awareness to support multiple boxes in one report with stable report-to-box linkage and idempotent/atomic persistence.
8. Add the manual-box fallback, display source/count in opening-minute selection, and remove the prohibited broad search.
9. Run typecheck, Prisma validation/generate, build, CI, then Preview smoke/functional tests. Recheck the exact commit before claiming success.

## Safety and acceptance gates

- Do not touch `main`, Neon Production/default branch, or Vercel Production.
- Do not run schema migrations or import reference data as part of this UI repair pass.
- Do not create a final distributable ZIP until the local runtime/database and workflow acceptance tests pass.
- A successful build or Preview deployment is not evidence that persistence, authentication, branch isolation, or all operational workflows work.
