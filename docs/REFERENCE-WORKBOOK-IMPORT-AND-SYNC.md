# CHM-SFD reference workbook import and synchronization

## Authoritative uploaded sources

The three independently maintained Excel workbooks supplied in this session were opened from the conversation uploads and matched byte-for-byte (SHA-256) to the three Library files. Their Drive URLs were also supplied by the user, but no live Google Drive connector action is available in this workspace: the Google Drive connector is disabled by the administrator. The attached and Library copies are therefore the inspected source snapshot; no claim is made that the current Drive files were fetched live.

- Projects workbook: `المشاريع المحدث.xlsx`; Library ID `libfile_10d8da07ab04819185a6c84663aa355d`.
- Locations workbook: `المواقع المحدث.xlsx`; Library ID `libfile_029cfd7d524c819189ffe6d83e3b4911`.
- Categories workbook: `التصنيفات المحدث.xlsx`; Library ID `libfile_2a1ab787693c81918c29b4d5afb93d6c`.
- Drive IDs supplied (association to workbook not verified): `1wIeVt8SpSXHbXgn1PhSvOLh4J3VGdC4P`, `1U5-tAW-tMYow6xGZ-ooi_F-iFZXmWal8`, `1xjx9lfHMF4ziD5pQ4UTqcuJ90CHsOqIV`. The Google Drive connector search returned the connector as `DISABLED_BY_ADMIN`; no live file metadata was available to prove which ID maps to which workbook.

## Inspected workbook facts

| Workbook | Sheets | Data rows | Structure and validation |
|---|---:|---:|---|
| Projects | 2 | 490 valid project rows | `المشاريع` has 111 columns; only 22 columns contain values in the current file. `ورقة1` is a one-column pivot-like list of sector labels, not a project table. Project number is unique (490/490). |
| Locations | 1 | 17,014 source rows | 4 hierarchy columns: governorate, directorate, sub-district, village/neighborhood. 10 governorates, 135 directorates, 396 sub-districts, 16,807 distinct village/neighborhood labels. There are 10 duplicate full tuples and one row with an empty village (`حضرموت / سيئون / عزلة الغرفة`). Deduplication produces 17,004 unique location tuples; the incomplete village row is retained as a valid parent-level record. |
| Categories | 1 | 158 source rows | 3 levels: primary, subcategory, second subcategory. 10 primary values, 50 subcategory values, 102 distinct third-level values. 39 rows intentionally have an empty third-level value; primary and subcategory are populated on all 158 rows. No duplicate full paths. |

Projects source has 490 unique project numbers. The `فرع` values are distributed across nine branches; the file contains 22 populated business columns, while the remaining legacy/export columns are blank. All 111 source headers are preserved in each project's JSON `sourceColumns` object so the original workbook fields are not discarded.

## Existing reference data observed in Neon (read-only inspection)

Project `chm-sfd-production` (`lively-term-37478992`) was inspected without writing to it. The default `main` branch was not modified.

- The test branch `chm-sfd-full-runtime-test-2026-12-18` currently has 508 project rows, 17,004 location rows, and 305 category rows.
- The new projects workbook has 490 projects; the 18 rows not present in the new workbook will be marked inactive by the snapshot importer, not deleted.
- The new categories workbook has 158 paths; 147 currently active legacy paths absent from this workbook will be marked inactive, not deleted.
- The locations workbook has 17,014 source rows but 10 exact duplicate tuples; after deduplication it produces 17,004 unique records, matching the current test-branch row count. The existing test branch uses the same raw unit-separator composite key as the updated importer.
- The production/default `main` branch currently has only 4 tables and older reference counts. It was read only; no changes were made.

## Import implementation

`POST /api/reference-import` now supports all three reference kinds: `projects`, `locations`, and `categories`.

- XLSX/CSV upload is restricted to a system administrator; the service-secret path is available for a future authorized Drive automation.
- Every workbook is first parsed and validated in dry-run mode. The UI requires a second explicit click to commit the previewed file.
- Project uniqueness uses `رقم المشروع`; all source columns are retained under `data.sourceColumns`.
- Location uniqueness uses the existing composite key `المحافظة + المديرية + العزلة + القرية/الحي` separated by U+001F. This deliberately preserves the key format already present in Neon; it does not introduce a new SHA-256 key namespace.
- Category uniqueness uses the three-level composite path separated by U+001F, consistent with the existing database keys.
- Snapshot replacement is transactional: previous active rows are marked inactive, then records in the new workbook are upserted active. Missing old rows are not deleted.
- Import audit metadata is written to `chm_reference_imports` in the same transaction.
- Settings now provides independent dry-run and commit controls for projects, locations, and categories.
- Each source workbook is below the existing 4 MiB upload limit in this inspected version (projects 263,682 bytes; locations 483,789 bytes; categories 16,798 bytes).

## Important safety and remaining work

- The three uploads and their Library copies have matching SHA-256 digests. The Drive IDs/URLs are recorded, but live Drive access is not currently available because the connector is disabled by administrator policy. Automatic scheduled Drive synchronization is not yet enabled.
- No import was executed in Neon in this turn. The new import path must pass CI and then be exercised against the dedicated test branch with an administrator session before it is considered verified.
- Do not run the import on the default `main` branch or Production Vercel environment. The test branch is the only allowed validation target in this phase.
- Existing reference rows that disappear from the new source become inactive; review the counts (18 projects, 147 categories) before approving the Preview import.
- Do not activate a scheduled Drive trigger until a successful manual dry-run, Preview import, row-count reconciliation, and hierarchical lookup tests have passed.

## Safe rollout

1. CI must pass on the exact commit containing the import changes.
2. Configure Preview-only `DATABASE_URL` and Better Auth secret to point to the dedicated Neon test branch.
3. Sign in as a system administrator in Preview and run dry-run for each workbook separately.
4. Review the expected counts and deactivation deltas before each commit.
5. Commit each workbook independently; verify active counts and hierarchy lookups.
6. Only after manual validation, implement and authorize Google Apps Script/Drive automation using the supplied Drive IDs and a Preview-only sync secret.
7. Keep Neon `main`, Vercel Production, and GitHub `main` unchanged until separate approval.