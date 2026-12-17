# حالة بيئات CHM-SFD — 2026-12-17

## GitHub / Vercel

- Repository: `fh2014eem-ux/special-octo-carnival`.
- Working login branch: `preview/fix-login-username-case`.
- Vercel project: `special-octo-carnival-1ayy` (`prj_mkyLXx7MF1IsmJiLlAo8JynUdwKT`).
- Latest deployment for the login branch: `READY`, Preview only.
- Deployment URL: https://special-octo-carnival-1ayy-fvkf0kgrz-fh2014eem-7974.vercel.app
- Commit: `2a98856ca56e6b6732bdad7e491712ce95b96adc`.
- Deployment readiness confirms a successful deployment, not functional completion of all modules.

### Environment variables

A read-only query for Preview environment variables explicitly scoped to `preview/fix-login-username-case` returned no entries. The project has variables scoped to other historical preview branches, including a separate branch `chm-sfd-api-security-fixes-2026-12-01` with names `DATABASE_URL`, `PRISMA_DATABASE_URL`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET`; values were not requested or read. Do not assume those branch-specific settings apply to the login branch.

Before assigning a database to the login branch, create/verify a dedicated isolated Neon validation branch and configure Preview variables only for that Git branch. Do not reuse secrets from unrelated branches or production.

## Neon

Read-only inventory confirmed:
- Target project `chm-sfd-production`, project ID `lively-term-37478992`, PostgreSQL 18, region `aws-us-east-1`.
- Legacy project `neon-cyan-car`, project ID `icy-dust-57856839`, PostgreSQL 18, region `aws-us-east-1`; preserve unchanged.
- The target project's default `main` branch `br-cold-sunset-bchwia5c` is currently `archived`.
- All listed validation branches under `chm-sfd-production` were also reported as `archived`, including:
  - `chm-schema-implementation-review`
  - `chm-auth-session-integration`
  - `chm-sfd-excel-import-test-2026-11-23`
  - `chm-sfd-preview-final-2026-11-26`
  - `chm-final-db-migration-validation-2026-11-26`
  - `chm-final-migration-validation-2026-11-26`
  - `chm-monitoring-feature-test-2026-11-26`
- Legacy project's default `main` branch was also reported as `archived`.

No branch was restored, unarchived, queried for application data, or modified in this check. Because the target default branch is archived and all listed validation branches are archived, do not treat the Neon target as currently ready for application connectivity. A new isolated test branch or restoration requires a deliberate choice after checking branch ancestry and data state.

## Next safe actions

1. Decide which archived validation branch is the correct ancestor for the next isolated test, or create a new test branch from a reviewed snapshot after confirming the contents.
2. Inspect its tables and `_prisma_migrations` in a read-only manner once it is queryable.
3. Align Prisma schema to that exact database and the approved Excel dictionary.
4. Add Vercel Preview environment variables scoped only to the selected CHM-SFD work branch after database identity is verified.
5. Do not change Production variables, Vercel Production deployment, or the legacy Neon project.
