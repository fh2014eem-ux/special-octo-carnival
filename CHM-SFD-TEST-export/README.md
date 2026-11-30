# CHM-SFD-TEST export (2026-12-01)

This branch preserves the CHM-SFD application source by branching from `chm-final-ui-requirements-2026-11-26`, and adds a read-only export of the Neon test database inspected on 2026-12-01.

## Source database
- Neon project: `CHM-SFD-TEST`
- Project ID: `royal-king-86822409`
- Branch: `chm-sfd-test-dev`
- Branch ID: `br-square-cherry-bchi22jm`
- Database: `neondb`
- PostgreSQL: 18
- Export scope: application schema `public` and its non-sensitive CHM branch reference rows.
- No writes were performed against Neon during this export.

## Contents
- `schema.sql`: CHM application tables, constraints, indexes, sequences and views reconstructed from Neon catalog metadata.
- `data.sql`: the 10 rows found in `public.chm_branches`.
- `EXPORT-REPORT.md`: exact inventory and exclusions.

## Verified row counts at export time
| Object | Rows |
|---|---:|
| public.chm_branches | 10 |
| public.chm_projects | 0 |
| public.chm_reference_categories | 0 |
| public.chm_reference_locations | 0 |
| public.chm_field_activities | 0 |
| public.chm_complaint_boxes | 0 |
| public.chm_box_opening_minutes | 0 |
| public.chm_attachments | 0 |
| public.chm_audit_events | 0 |
| neon_auth.user / account / session | 0 / 0 / 0 |
| neon_auth.project_config | 1 (excluded; internal integration metadata) |

## Important
This is a source-and-database-structure archive, not a full binary Neon backup and not a production-ready restore package. The 10 branch records are the only non-empty CHM application table in the inspected test branch. The test database contained no projects, locations, categories, complaints, field activity, complaint boxes, minutes, attachments or audit events.

Neon Auth internal tables and `project_config` are deliberately excluded. No passwords, tokens, connection strings, auth sessions, environment-variable values or credentials are stored here.

Before restoring this schema into another database, compare it with the approved Prisma schema and the approved Excel operational workbook. Do not run this SQL against production without a separate reviewed migration and backup.
