# Field Awareness Attachment Audit

Date: 2026-12-18
Branch: `chm-ui-implementation-pass1-2026-12-17`
Reviewed HEAD: `c30143fbe94ede5f52ff715892af80101515d264`

## Verified current behavior

- `app/api/field-awareness/route.ts` accepts JSON only (`request.json()`).
- The create operation explicitly writes `attachments: null`; no file bytes or attachment metadata are persisted.
- `FieldAwareness.attachments` is currently a nullable scalar string, not a relational attachment collection.
- `app/(main)/field-activities/page.tsx` submits the report as JSON and removes the browser draft after the API confirms success.
- The final report attachment input is disabled and accompanied by a warning that uploads are not enabled.
- Other file inputs in `FieldFormContent.tsx` are presentational controls only; they are not included in the report payload or uploaded.
- The report's structured fields are stored in `FieldAwareness.details` JSON, but this does not store uploaded file contents.

## Required implementation before calling uploads complete

1. Add a dedicated `FieldAwarenessAttachment` table with file name, verified MIME type, size, binary content (or a separately approved private object-storage design), creation timestamp, and a cascading relation to `FieldAwareness`.
2. Add a reviewed Prisma migration; do not apply it to any Neon branch until a disposable test target and explicit approval are in place.
3. Change report creation to multipart/form-data, validate count, total size, per-file size, allowed MIME types and file signatures on the server, and save report plus attachments transactionally.
4. Add a branch-scoped authenticated download endpoint. Never expose public attachment URLs.
5. Replace decorative file inputs with a single clear attachment workflow, show selected file names and limits, and retain draft/report data if upload fails.
6. Add tests for unauthorized access, cross-branch access, invalid signatures, oversized files, duplicate request keys, and successful upload/download.

## Acceptance status

**Not implemented / not tested.** Existing report creation can save structured report data, but file uploads must not be represented as persisted. No Neon migration or database changes were made during this audit.
