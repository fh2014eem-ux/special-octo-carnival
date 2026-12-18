# Field Awareness Attachment Implementation

Date: 2026-12-18
Branch: `chm-ui-implementation-pass1-2026-12-17`

## Code changes

- Added Prisma model `FieldAwarenessAttachment` related to `FieldAwareness` with cascading deletion.
- Added migration `20261218110000_field_awareness_attachments`; it has been committed but **not applied to any database**.
- Changed `POST /api/field-awareness` to accept multipart form data, validate file signatures for PDF/JPEG/PNG, and persist files in the same transaction as the report and audit records.
- Enforced a maximum of 8 files and a total request attachment budget of 4 MiB (including an individual file maximum of 4 MiB) to remain below common serverless request-body limits.
- Added authenticated attachment download endpoint:
  `GET /api/field-awareness/[id]/attachments/[attachmentId]`.
- The download endpoint checks the report's branch against the authenticated user's branch; system administrators retain cross-branch access.
- Replaced disconnected file inputs with one attachment picker; selected files are submitted together with the report and cleared only after successful save.

## Accepted file types

- PDF: `%PDF-` signature
- JPEG: JPEG start signature
- PNG: PNG signature

The declared browser MIME type must also match the detected signature. DOC/DOCX and other formats are intentionally not accepted in this implementation.

## Important limitations / verification still required

- Database migration has not been applied. Until the migration is run against an approved disposable test database, the new Prisma model cannot be exercised against a live database.
- No authenticated HTTP integration tests have yet been run for valid upload/download, invalid signatures, size limits, unauthorized users, or cross-branch denial.
- Attachments are stored as PostgreSQL `BYTEA`; private object storage is not configured.
- No production deployment, Vercel environment change, Neon migration, or main-branch merge was performed.
- Full CI must pass on the final code HEAD before this feature can be accepted.
