# CHM-SFD — Prisma migration baseline assessment (2026-12-18)

## Decision

Do not run `prisma migrate deploy` against the current Neon full-runtime test branch or production. The four committed migration folders are incremental migrations, not a clean-install history. The current full-runtime Neon branch was populated with direct SQL and has no matching `_prisma_migrations` records.

## Verified repository state

- The current Prisma schema declares the Better Auth tables (`user`, `account`, `session`, `verification`), operational tables, attachments, referrals, inventory, and the CHM reference snapshot tables.
- The committed migration folders are:
  - `20261218070000_inventory_ledger_integer_quantities`
  - `20261218090000_complaint_referrals_respondents`
  - `20261218110000_field_awareness_attachments`
  - `20261218130000_reference_data_snapshot_import`
- The inventory migration creates inventory tables and adds CHECK constraints that are not represented as Prisma schema attributes.
- The referral migration depends on pre-existing `ComplaintOperation`; it also creates a fallback `ComplaintOperationAttachment` table and adds a referral FK/column.
- The field-awareness attachment migration depends on pre-existing `FieldAwareness`.
- The reference snapshot migration uses explicit SQL table names and indexes matching the mapped Prisma models.

## Why a clean deployment is blocked

A blank PostgreSQL database does not contain the legacy/authentication and operational tables required by the incremental migrations. Running these migrations in sequence on an empty database therefore cannot establish the complete application schema. Conversely, the isolated Neon full-runtime branch already has the DDL from direct SQL but no Prisma migration history; replaying the existing migrations there can fail on duplicate objects and constraints.

## Safe baseline procedure

1. Freeze the schema revision used for the baseline and do not mix it with an Excel import.
2. Generate a candidate initial migration from the committed schema using the repository-pinned Prisma CLI:
   `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`.
3. Review the generated SQL against every Prisma model and mapped table. Confirm all Better Auth tables, operational tables, indexes, unique constraints, FK actions, binary attachment columns, JSONB fields, and reference snapshot tables are present.
4. Reintroduce the business CHECK constraints from the current inventory/referral SQL into the candidate baseline, and verify whether any other database-only constraints exist in the actual schema export. Do not assume Prisma schema generation preserves SQL-only constraints.
5. On a newly created disposable PostgreSQL database, place only the reviewed baseline migration in a clean migration directory and run `prisma migrate deploy`. Then run `prisma migrate status`, schema diff, and the complete CI typecheck/build/HTTP suite.
6. Run a second clean database test from the same migration history to prove repeatability. Preserve the generated SQL and command logs as CI artifacts.
7. Only after clean-install success, decide how to adopt an existing database: compare its live schema with the baseline using `prisma migrate diff --from-url ... --to-schema-datamodel ...`; reconcile any differences and back up first. Mark a baseline as applied with `prisma migrate resolve --applied <baseline-name>` only after proving the existing schema already matches. Never use `migrate resolve` to conceal drift.
8. Treat the current direct-SQL Neon test branch as non-migratable until a schema comparison and explicit reconciliation plan are approved. Do not replay DDL there.

## Authenticated HTTP test prerequisites

The current CI smoke test proves only unauthenticated rejection and fail-closed public intake. The app uses Better Auth with the username plugin, database-backed sessions, and server-controlled additional user fields (`role`, `branch`, `active`). A reliable authorization suite must create isolated test users through a supported Better Auth credential-hashing/API path, sign in through the real auth endpoint, retain the issued session cookie, and test:
- active user with a permitted branch role;
- active user with a non-manager role (read vs write expectations);
- same role on a different branch (must not read or mutate another branch's record);
- system administrator (cross-branch access only where explicitly allowed);
- inactive account (session rejected);
- no session (401);
- public intake without configured branch (503).

Do not manufacture Better Auth password hashes or session cookies. The official Better Auth Test Utils documentation describes a safer test-only route: a separate Better Auth test instance with `testUtils()` (not the production auth config), then `ctx.test.createUser()`, `saveUser()`, `login()` or `getAuthHeaders()`, and `deleteUser()` for cleanup. This can create real database-backed sessions without hard-coding password hashes. The documentation explicitly recommends keeping this privileged helper out of production auth configuration. The repository lockfile resolves `better-auth` exactly to `1.7.7` (confirmed in `pnpm-lock.yaml`), and the current official Test Utils documentation documents these helpers. This establishes the intended test-only API path, but it does not prove that the test instance is correctly configured against this application's custom `username` plugin, `role`/`branch`/`active` additional fields, and pg Pool adapter. Confirm those details with a compile-and-run test in isolated CI before using it for authorization assertions. If compatible, reuse the same DB schema and `BETTER_AUTH_SECRET` in the test-only auth instance, but keep it isolated from the production singleton. Then test actual HTTP routes with those session headers and clean all test users/operations in `finally`.

## Scope and safety

This assessment is read-only with respect to all databases and deployments. No Neon branch, Vercel project, production environment, or `main` branch was changed. This document does not certify migration readiness; it records the verified blocker and the safe path to resolve it.
