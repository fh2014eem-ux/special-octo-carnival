# CHM-SFD-TEST — Export report

## Provenance
- Captured: 2026-12-01
- Neon project: `CHM-SFD-TEST` (`royal-king-86822409`)
- Neon branch: `chm-sfd-test-dev` (`br-square-cherry-bchi22jm`)
- Database: `neondb`
- PostgreSQL major version: 18
- Branch state: `ready`
- GitHub source branch used as application-code base: `chm-final-ui-requirements-2026-11-26`
- Export branch: `chm-sfd-test-export-2026-12-01`

## Exported database objects
Nine CHM tables were present:
1. `chm_attachments`
2. `chm_audit_events`
3. `chm_box_opening_minutes`
4. `chm_branches`
5. `chm_complaint_boxes`
6. `chm_field_activities`
7. `chm_projects`
8. `chm_reference_categories`
9. `chm_reference_locations`

Three views were present:
- `v_chm_box_alerts`
- `v_chm_box_dashboard`
- `v_chm_minutes_history`

Catalog metadata also showed primary/unique/check/foreign-key constraints, indexes and sequence objects. These are represented in `schema.sql`. The SQL was reconstructed from the live catalog descriptions, not produced by a native `pg_dump`; compare against the source schema before restore. In particular, the source catalog inspection showed sequence objects but did not expose sequence ownership/default bindings for the ID columns, so those bindings are not inferred here.

## Data inventory
| Table | Rows |
|---|---:|
| chm_branches | 10 |
| chm_projects | 0 |
| chm_reference_categories | 0 |
| chm_reference_locations | 0 |
| chm_field_activities | 0 |
| chm_complaint_boxes | 0 |
| chm_box_opening_minutes | 0 |
| chm_attachments | 0 |
| chm_audit_events | 0 |

The 10 branch rows are exported in `data.sql`.

## Exclusions and safeguards
- `neon_auth` is an internal authentication schema, not application source data.
- `neon_auth.user`, `account`, and `session` each contained zero rows.
- `neon_auth.project_config` contained one row; it was intentionally excluded because it is internal integration configuration and is not needed as an application data export.
- No connection strings, passwords, API keys, environment variable values, auth tokens, session tokens or secrets were copied.
- No SQL writes, schema changes, data changes, migrations, branch deletion or project deletion were performed in Neon.

## Restore caution
Do not apply these files to the retained application database or production. First compare the schema to the application's Prisma schema and approved Excel workbook, resolve differences, then prepare a reviewed migration against a disposable/test branch with a backup.
