# CHM-SFD reference workbook import

## Approved sources

The locations and projects are two independent Excel sources and must never be merged into one workbook or overwrite each other:

- Locations workbook: `1ffqU0Jn5q6n9rHIxX7pLzfZO-PILQsgs`
- Projects workbook: `1ShVONcFSl-bqRxBdiKd-SWcfUojFrQY2`

The source files are read-only. The import creates a database snapshot and an audit record.

## Current implementation

- `POST /api/reference-import` accepts an XLSX/CSV multipart upload or a JSON batch from the Drive Apps Script.
- Only a system administrator or a request with the configured `CHM_REFERENCE_SYNC_SECRET` can import.
- The manual UI first performs a dry-run validation. The user must explicitly press the confirmation action to replace the active snapshot.
- The import checks required headers, required values, duplicate project numbers, and duplicate location tuples.
- Snapshot replacement and its import audit row run in one database transaction.
- Locations and projects are imported separately.
- Reference reads are served by `GET /api/reference-data`.
- Classifications remain sourced from the approved Word reference; neither Excel workbook is treated as the classifications source.

## Database migration

`20261218130000_reference_data_snapshot_import` creates the location, project, category, and import-audit tables represented in Prisma. The migration has been added to the isolated branch; it has not been applied to Neon.

## Important limits and outstanding validation

- Upload and JSON batch size is currently limited to 4 MiB. The full locations workbook has approximately 17,014 rows, so its actual XLSX size and expanded JSON payload must be measured before assuming it fits. If it exceeds the limit, implement a staged/chunked snapshot import before syncing the full workbook. Do not split a snapshot into independent replace operations.
- The Apps Script requires Drive API advanced service and a Preview-only URL and secret. It has not yet been authorized or run against the user's Drive.
- The two source workbook contents have not yet been read in this execution, so exact sheet names, header row positions, column aliases, row counts, and total transfer sizes remain to be verified.
- Do not configure a scheduled trigger until a manual dry run and a successful Preview import have been reviewed.
- Do not apply this migration to the Neon test branch or production without explicit authorization.
- CI success is not a substitute for HTTP-level import tests, row-count reconciliation, or checking the hierarchical lookup endpoints with representative accounts.

## Safe rollout sequence

1. Confirm the exact source files and their current sheet structures in Drive.
2. Measure file sizes and estimated JSON payloads. Add chunked staging if the locations source exceeds the limit.
3. Run manual dry-run validation for each workbook independently.
4. Apply the migration only to a disposable Neon test branch after explicit approval.
5. Import each source into the test branch and reconcile counts and hierarchy levels.
6. Test reference reads and branch-scoped project visibility.
7. Only then consider enabling the daily Drive trigger in Preview. Production remains out of scope.
