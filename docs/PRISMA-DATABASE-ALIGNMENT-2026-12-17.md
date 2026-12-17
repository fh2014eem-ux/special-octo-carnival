# Prisma / PostgreSQL Alignment Audit — 2026-12-17

## Scope and evidence

This audit compares the current `prisma/schema.prisma` on branch `chm-ui-implementation-pass1-2026-12-17` with the PostgreSQL 19 schema-only dump supplied for the local test database `chm_sfd_local_test` (collected 2026-12-17).

- Branch head reviewed: `4a147417ad065e085af57ffcc70a576e86893ee3`.
- Current Prisma schema blob: `ac6a9f9d6bf6e669c6460304cb34245a3bcee7bc`.
- Schema-only dump SHA-256 recorded by the user: `B6648E52A396CF6A0EC0B173CD061CDF0B1C4B83001707DA7FB52D7513B33E64`.
- The dump describes structure, constraints, indexes and foreign keys; it does not establish row contents or prove the current live database has not changed since collection.

No database connection, migration, `db push`, seed, or data write was performed during this audit.

## Executive finding

The Prisma schema currently defines 7 models. The supplied PostgreSQL schema contains 19 application tables plus Prisma's `_prisma_migrations` table. The current Prisma schema is therefore not a faithful representation of the tested database and must not be used to generate or apply migrations until reconciled.

## Table/model inventory

| PostgreSQL table | Current Prisma model | Finding |
|---|---|---|
| `user` | `User` | Exists, but field definitions conflict (see below). |
| `account` | — | Missing Better Auth model. |
| `session` | — | Missing Better Auth model. |
| `verification` | — | Missing Better Auth model. |
| `ComplaintOperation` | `ComplaintOperation` | Exists, but 5 columns are missing from Prisma. |
| `ComplaintOperationAttachment` | — | Missing attachment model and relation. |
| `AuditLog` | `AuditLog` | Exists; database has no FK from `operationId`, and none should be invented. |
| `FieldAwareness` | `FieldAwareness` | Exists, but 4 columns are missing. |
| `FieldBox` | `FieldBox` | Exists, but multiple operational/provenance columns are missing. |
| `FieldBoxAttachment` | — | Missing attachment model and relation. |
| `BoxOpeningMinute` | `BoxOpeningMinute` | Exists, but 8 columns are missing. |
| `BoxOpeningMinuteAttachment` | — | Missing attachment model and relation. |
| `FieldMonitoringVisit` | — | Missing model. |
| `FieldMonitoringAttachment` | — | Missing attachment model and relation. |
| `InventoryItem` | `InventoryItem` | Present; confirm exact defaults/indexes in final schema pass. |
| `chm_reference_locations` | — | Missing reference model. |
| `chm_reference_projects` | — | Missing reference model. |
| `chm_reference_categories` | — | Missing reference model. |
| `chm_reference_imports` | — | Missing import-history model. |
| `_prisma_migrations` | Prisma-managed | Do not model manually; preserve migration history. |

## Confirmed field mismatches

### Better Auth user

The current Prisma `User` model has a `password` column and makes `email` optional. The database `user` table has no `password` column and requires `email`. Password credentials are stored in `account.password`. The current model also needs to represent `emailVerified`, `image`, and `displayUsername` exactly as stored.

The final model must use `@@map("user")` and match Better Auth's configured field mapping. Do not add a password field to `user`.

### ComplaintOperation

The following database columns are absent from the current Prisma model:

- `branch` (NOT NULL, default `الإدارة العامة`)
- `createdById` (nullable; FK to `user.id`, ON DELETE SET NULL)
- `additionalData` (nullable text)
- `minutesNo` (nullable text)
- `responseMessage` (nullable text)

The existing `assignedToId` FK must be preserved. The attachment table is related to `ComplaintOperation.id` with ON DELETE CASCADE.

### FieldAwareness

The database additionally contains:

- `details` JSONB, nullable
- `hasBox` boolean NOT NULL DEFAULT false
- `boxCount` integer NOT NULL DEFAULT 0
- `requestKey` nullable text with a unique index

### FieldBox

The database additionally contains:

- `boxCount`, `status`
- Opening responsible contact fields: `openingResponsibleName`, `openingResponsibleRole`, `openingResponsiblePhone`, `openingResponsibleNotes`
- Delivery responsible contact fields: `deliveryResponsibleName`, `deliveryResponsibleRole`, `deliveryResponsiblePhone`, `deliveryResponsibleNotes`
- Project metadata: `projectSector`, `projectUnit`, `funder`
- Status/provenance fields: `notInstalledReason`, `statusUpdatedAt`, `statusUpdatedBy`, `sourceType`, `sourceAwarenessId`, `sourceBoxIndex`, `sourceBoxKey`, `manualRequestKey`

Preserve the FK from `sourceAwarenessId` to `FieldAwareness.id` (ON DELETE SET NULL), the attachment FK via `boxNumber`, and all unique indexes listed below.

### BoxOpeningMinute

The database additionally contains:

- `minutesDate`
- `totalDocuments`
- `delayStatus`
- `deliveredBy`
- `deliveryMethod`
- `deliveryDelayReason`
- `openingDelayReason`
- `submittedVia`

The `boxNumber` FK references `FieldBox.boxNumber` with ON DELETE RESTRICT. Model its attachment table separately.

### Field monitoring and reference data

The current schema omits all of `FieldMonitoringVisit`, `FieldMonitoringAttachment`, and the four `chm_reference_*` tables. These are not optional if the application is to use the existing database consistently.

## Constraints and indexes that must be preserved

The dump confirms, among others:

- Unique: `user.email`, `user.username`, `session.token`, `ComplaintOperation.operationNumber`, `FieldAwareness.requestKey`, `FieldBox.boxNumber`, `FieldBox.sourceBoxKey`, `BoxOpeningMinute.minuteNumber`.
- Composite unique: `FieldBox(manualRequestKey, sourceBoxIndex)` and `FieldBox(sourceAwarenessId, sourceBoxIndex)`.
- Indexes: `ComplaintOperation(branch, createdAt)`; `BoxOpeningMinute(boxNumber, createdAt)`; `BoxOpeningMinute(branch, createdAt)`; `FieldBox(sourceAwarenessId)`; `FieldBoxAttachment(boxNumber)`; `FieldMonitoringVisit(branch, createdAt)`; `FieldMonitoringVisit(projectNumber)`; `FieldMonitoringAttachment(visitId)`; `ComplaintOperationAttachment(operationId)`; `BoxOpeningMinuteAttachment(minuteId)`; plus reference hierarchy/project-name and Better Auth lookup indexes.
- Foreign keys: Better Auth account/session to user; operation attachments to operations; operation creator/assignee to user; FieldBox to FieldAwareness; box attachments to FieldBox; minute to FieldBox; minute attachments to minute; monitoring attachments to visit.

The dump does **not** define a foreign key from `AuditLog.operationId`. Do not add one without a separate retention/deletion policy decision.

## Recommended reconciliation sequence

1. Treat this dump as the structural baseline for the local test database, subject to a fresh local schema export before any database-changing operation.
2. Rewrite `schema.prisma` to model every application table and every confirmed column, default, unique constraint, index, and FK. Map snake_case reference columns with `@map` and table names with `@@map`.
3. Align Better Auth's Prisma adapter/schema configuration with the actual `user`, `account`, `session`, and `verification` columns. Keep password in `account`, not `user`.
4. Run only non-mutating validation first: Prisma schema formatting/validation and generated-client compilation in an isolated checkout with dependencies installed. Do not connect to Neon for this step.
5. Compare Prisma's introspected model shape against the dump and review every proposed migration SQL statement.
6. Only after review, backup, and explicit approval may any migration be considered. No `db push` is authorized by this audit.

## Current gate

**Blocked:** Prisma/database alignment is incomplete. The branch's existing schema is demonstrably stale relative to the supplied database schema. This report is an audit artifact only; it does not certify TypeScript, build, runtime, authentication, or deployment.
