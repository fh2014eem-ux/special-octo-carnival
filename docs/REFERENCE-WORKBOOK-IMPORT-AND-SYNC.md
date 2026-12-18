# CHM-SFD reference workbook import and synchronization

## Authoritative uploaded sources

The three independently maintained Excel workbooks were downloaded from the user-supplied Google Sheets export URLs and inspected. Their exported bytes were compared with the conversation attachments using SHA-256; all three matched exactly. The same attachment copies had already matched their Library copies byte-for-byte. The Google Drive connector remains disabled by administrator policy, but the supplied spreadsheet export URLs were reachable for this controlled read and one-time import.

- Projects workbook: `المشاريع المحدث.xlsx`; Library ID `libfile_10d8da07ab04819185a6c84663aa355d`.
- Locations workbook: `المواقع المحدث.xlsx`; Library ID `libfile_029cfd7d524c819189ffe6d83e3b4911`.
- Categories workbook: `التصنيفات المحدث.xlsx`; Library ID `libfile_2a1ab787693c81918c29b4d5afb93d6c`.
- Verified Drive/Sheets export mapping (identified from the downloaded workbook contents and confirmed by SHA-256 against the attached copies):
  - Projects: `1U5-tAW-tMYow6xGZ-ooi_F-iFZXmWal8`.
  - Locations: `1wIeVt8SpSXHbXgn1PhSvOLh4J3VGdC4P`.
  - Categories: `1xjx9lfHMF4ziD5pQ4UTqcuJ90CHsOqIV`.
- SHA-256 values: projects `df26223aeb045b362a8bd2d097dc5c93d100d44cb5dbc67c93c2f8a097543fce`; locations `eb909b16312bbe38caea781fda5c5efc140c044ec746f1d546646e69e5a39577`; categories `04864e72452ca12f8c02af41b2bdd65975be23291e23af88e6ec9db71a1d41b6`.

## Inspected workbook facts

| Workbook | Sheets | Data rows | Structure and validation |
|---|---:|---:|---|
| Projects | 2 | 490 valid project rows | `المشاريع` has 111 columns; only 22 columns contain values in the current file. `ورقة1` is a one-column pivot-like list of sector labels, not a project table. Project number is unique (490/490). |
| Locations | 1 | 17,014 source rows | 4 hierarchy columns: governorate, directorate, sub-district, village/neighborhood. 10 governorates, 135 directorates, 396 sub-districts, 16,807 distinct village/neighborhood labels. There are 10 duplicate full tuples and one row with an empty village (`حضرموت / سيئون / عزلة الغرفة`). Deduplication produces 17,004 unique location tuples; the incomplete village row is retained as a valid parent-level record. |
| Categories | 1 | 158 source rows | 3 levels: primary, subcategory, second subcategory. 10 primary values, 50 subcategory values, 102 distinct third-level values. 39 rows intentionally have an empty third-level value; primary and subcategory are populated on all 158 rows. No duplicate full paths. |

Projects source has 490 unique project numbers. The `فرع` values are distributed across nine branches; the file contains 22 populated business columns, while the remaining legacy/export columns are blank. All 111 source headers are preserved in each project's JSON `sourceColumns` object so the original workbook fields are not discarded.

## Existing reference data observed in Neon (read-only inspection)

Project `chm-sfd-production` (`lively-term-37478992`) was inspected. All writes described below were confined to the dedicated test branch `chm-sfd-full-runtime-test-2026-12-18` (`br-divine-cell-bcsc3uph`). The default `main` branch and Vercel Production were not modified.

Before import, the test branch held 508 projects, 17,004 locations, and 305 categories. After the three successful snapshot imports, its verified active/inactive counts are:

| Reference | Active after import | Inactive legacy rows | Total retained |
|---|---:|---:|---:|
| Projects | 490 | 18 | 508 |
| Locations | 17,004 | 0 | 17,004 |
| Categories | 158 | 147 | 305 |

No rows were hard-deleted. The 18 legacy projects and 147 legacy category paths absent from the new source are retained with `active = false`. The 10 duplicate location tuples were deduplicated; the parent-level row `حضرموت / سيئون / عزلة الغرفة` remains valid and retained.

The imported project distribution matches the source workbook: الإدارة العامة 39، إب 4، الحديدة 8، تعز 197، حضرموت 22، ذمار 33، صنعاء 34، عدن 122، عمران 31.

## Import implementation

`POST /api/reference-import` now supports all three reference kinds: `projects`, `locations`, and `categories`.

- XLSX/CSV upload is restricted to a system administrator; the service-secret path is available for an authorized one-time sync or future Drive automation.
- A final review found and fixed a multipart validation oversight: `categories` was accepted by the JSON parser but rejected by the multipart upload guard. The guard now accepts all three reference kinds.
- Every workbook is first parsed and validated in dry-run mode. The UI requires a second explicit click to commit the previewed file.
- Project uniqueness uses `رقم المشروع`; all source columns are retained under `data.sourceColumns`.
- Location uniqueness uses the existing composite key `المحافظة + المديرية + العزلة + القرية/الحي` separated by U+001F. This deliberately preserves the key format already present in Neon; it does not introduce a new SHA-256 key namespace.
- Category uniqueness uses the three-level composite path separated by U+001F, consistent with the existing database keys.
- Snapshot replacement is transactional: previous active rows are marked inactive, then records in the new workbook are upserted active. Missing old rows are not deleted.
- Import audit metadata is written to `chm_reference_imports` in the same transaction.
- Settings now provides independent dry-run and commit controls for projects, locations, and categories.
- Each source workbook is below the existing 4 MiB upload limit in this inspected version (projects 263,682 bytes; locations 483,789 bytes; categories 16,798 bytes).

## Actual test-branch import and verification

The three Drive/Sheets exports passed API dry-run validation, then were imported independently into the isolated Neon test branch through `POST /api/reference-import`. The API returned HTTP 200 for each transaction:

| Source | Received rows | Imported unique rows | Duplicates | Import audit ID |
|---|---:|---:|---:|---|
| `المشاريع.xlsx` | 490 | 490 | 0 | `da2a5fb3-8b53-408a-915d-a0004dfcaed1` |
| `المواقع.xlsx` | 17,014 | 17,004 | 10 | `01a9abbb-0ed6-4237-88cf-1d29eb8ff3ef` |
| `التصنيفات.xlsx` | 158 | 158 | 0 | `4b8a6f13-e6cf-4e25-ad1e-4c06dd5e81a1` |

Post-import SQL verification confirmed the active/inactive counts in the table above, and confirmed the nine-branch project distribution. Import audit rows retain each source Drive ID. Synthetic dry-run tests also verified the three parsers; a real XLSX multipart dry-run for categories returned HTTP 200. A request without the service credential returned HTTP 403, confirming the route remains protected.

The Drive connector is still disabled by administrator policy, so this was a controlled one-time download from the three supplied spreadsheet export URLs, not a scheduled/live connector sync. Automatic recurring Drive synchronization remains unconfigured.

## Important safety and remaining work

- All database writes were restricted to `chm-sfd-full-runtime-test-2026-12-18`. Neon `main`, Vercel Production, and GitHub `main` were not changed.
- Legacy rows absent from the current reference files were soft-deactivated only; no hard deletes were issued.
- The temporary Preview sync credential was blanked/disabled after the one-time validation, the short-lived Vercel share-link bypass was revoked, and the one-off sandbox was deleted. Do not retain a permanent service-secret bypass.
- Before any production rollout, review the 18 inactive projects and 147 inactive category paths, run hierarchy lookup and application workflow tests, and obtain separate production approval.
- Do not activate scheduled Drive synchronization until the connector/automation identity, file ownership, update cadence, error alerts, and rollback procedure are formally configured.

## Safe rollout

1. Linux CI on the reference-import implementation passed all checks (install, Prisma schema/client, API guards, legacy Store audit, TypeScript, Next.js production build, and HTTP smoke checks).
2. Windows runner validation run `50351725507` completed successfully on commit `72b1ecf7359321c03d5ab72dbdd7ef7f4a49059c`. The Windows job ran the repository's `verify:local` script, including Prisma validation/generation, TypeScript, static project checks, and Next.js production build; it then packaged and uploaded the source ZIP.
3. The Windows script was hardened for Windows PowerShell 5.1 UTF-8 handling and now validates both `DATABASE_URL` and `PRISMA_DATABASE_URL` are local-only before running. The static verifier was aligned with the current `lib/legacy-store.ts` / `lib/memory-store.ts` layout.
4. Vercel Preview latest deployment for commit `72b1ecf7359321c03d5ab72dbdd7ef7f4a49059c` reached `READY`. The package build script now runs `prisma generate && next build` so a restored Vercel build cache cannot leave a stale Prisma Client.
5. Preview has branch-scoped sensitive `DATABASE_URL`, `PRISMA_DATABASE_URL`, and `BETTER_AUTH_SECRET`, restricted to the development branch and the isolated Neon test branch. The temporary reference-import service credential was disabled after the import.
6. A clean Windows-test ZIP was prepared at 1.4 MB, SHA-256 `03e2dfa5926bf9b692d2989307ac8daa272b0e8ad67481a0719f7f6f3f576ede`. It excludes `node_modules`, `.env.local`, build caches, and archived recovery-source duplicates; no database credentials are bundled.
7. Remaining: the user must run the ZIP on the actual Windows 10 laptop with a separate local PostgreSQL database, then manually verify login, Arabic RTL screens, reference dropdown hierarchy, and complaint/operation workflows. This local-device test is not claimed complete.
8. Configure recurring Drive automation only after an approved connector/service identity, cadence, monitoring, and rollback are established.
9. Keep Neon `main`, Vercel Production, and GitHub `main` unchanged until separate approval.