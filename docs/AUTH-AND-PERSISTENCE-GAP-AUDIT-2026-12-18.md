# Authentication and Persistence Gap Audit — 2026-12-18

## Scope

Read-only source review on branch `chm-ui-implementation-pass1-2026-12-17`, after Prisma schema reconciliation.

Reviewed:
- `lib/auth.ts`
- `lib/auth-client.ts`
- `lib/db/index.ts`
- `lib/db/schema.ts`
- `lib/prisma.ts`
- `lib/data.ts`
- `lib/store-context.tsx`
- `app/api/auth/[...all]/route.ts`
- `prisma/schema.prisma`

No runtime credentials were read. No database or deployment changes were made.

## Verified current architecture

1. `lib/auth.ts` initializes Better Auth with the PostgreSQL `Pool` from `lib/db/index.ts`. It does not configure Better Auth to use Prisma.
2. `lib/db/index.ts` creates both a pg Pool and a Drizzle client.
3. `lib/db/schema.ts` defines Better Auth tables and also a Drizzle `complaints` table. The supplied PostgreSQL schema-only export contains `ComplaintOperation`, not a table named `complaints`. The Drizzle complaint declaration is therefore stale relative to the supplied DB schema and must not be used for operational persistence.
4. `lib/prisma.ts` exports a Prisma singleton.
5. `lib/data.ts` uses Prisma's `ComplaintOperation` for its complaint CRUD functions. It falls back to `memoryStore` outside Production; in Production it throws when no database URL is configured.
6. `lib/auth-client.ts` exports Better Auth client methods, including `signIn`, `signOut`, and `useSession`.
7. `lib/store-context.tsx` still performs local username/password comparison against seeded/local data, stores a client-side session in `localStorage`, persists broad operational state in `localStorage`, and implements logout locally. It does not call Better Auth `signIn`, `signOut`, or `useSession`.

## Confirmed risks and gaps

### Authentication split

The app currently has two distinct authentication paths:
- Better Auth server endpoints backed by PostgreSQL.
- StoreContext local login based on local data and a browser-stored session.

The presence of a Better Auth endpoint/client does not establish that the visible application uses it. This split can cause authentication bypass, inconsistent sessions, and incorrect identity attribution.

### Local operational persistence

StoreContext continues to own users, operations, field reports, boxes, analyses, follow-ups, stock, stock requests, and responders in browser state/localStorage. That state is not centrally shared across users or branches and is not a durable audit trail.

### Drizzle schema divergence

The Drizzle schema defines a `complaints` table not present in the supplied PostgreSQL export. Do not call Drizzle CRUD against this declaration. The operational source of truth should remain Prisma models mapped to the existing tables unless a separately approved architecture decision changes that.

### Better Auth schema/configuration review still required

The database has custom user fields `username`, `displayUsername`, `role`, `branch`, and `active`. The current Better Auth config does not explicitly show a username plugin or additional user-field configuration. Verify the exact sign-in identifier and custom-field behavior before migrating the UI to Better Auth. Do not assume the username fields are handled merely because they exist in PostgreSQL.

### Audit identity and branch enforcement

Because the StoreContext's current identity is client-managed, it cannot be trusted for authorization or audit attribution. Branch scoping and role checks must move to server-side session-derived authorization in each protected API.

## Recommended next implementation slice

Implement authentication integration as one controlled end-to-end slice before migrating the other modules:

1. Confirm the Better Auth version's supported username sign-in/plugin and custom user fields against the installed lockfile version.
2. Configure Better Auth so its persisted schema matches the reconciled PostgreSQL tables exactly; retain `pg.Pool` as the adapter unless a separately reviewed migration to Prisma is chosen.
3. Replace StoreContext's local password comparison and local session with Better Auth client session/sign-in/sign-out.
4. Remove password values from client-side user state and API responses.
5. Add a server-side authorization helper that derives user ID, role, and branch from the verified Better Auth session.
6. Protect the operations APIs and scope all reads/writes by server-derived role/branch.
7. Keep localStorage only for non-sensitive UI preferences, not users or operational records.
8. Add tests for sign-in, sign-out, inactive accounts, branch isolation, and unauthorized access.

Only after this slice is tested should the same migration pattern be applied to field activities, complaint boxes, monitoring, analysis, and inventory.

## Validation status

GitHub Actions run `50157154909` completed successfully on commit `892bc236cd0368fa8695929d5c137ab4e370bf26`. Dependency installation, Prisma validation, Prisma Client generation, TypeScript checking, and Next.js production build all passed. The audit-document commit was added afterward and did not change application code or the Prisma schema. This CI result does not test a live database connection, Better Auth sign-in, branch authorization, data migration, or deployed runtime.

## Safety boundary

No Better Auth data migration, SQL migration, `db push`, Neon connection, production change, or deployment was performed.

## Follow-up: Preview login failure and recovery feature (2026-12-18)

A read-only Neon test-branch query confirmed the requested faheem account exists, is active, has the administrator role, and has a credential account row with a non-empty password hash. The query did not retrieve or expose the hash and did not attempt to verify a password. The account email is not marked verified; the current Better Auth configuration does not require email verification for password sign-in, so that flag alone does not explain the rejection.

Source review found that the Preview Better Auth base URL preferred VERCEL_PROJECT_PRODUCTION_URL over the deployment-specific VERCEL_URL. This could make a Preview instance construct auth URLs against the Production domain. The order was corrected to prefer VERCEL_URL, and the explicit BETTER_AUTH_URL is included among trusted origins.

Added:
- /forgot-password: accepts the account's registered email and returns a non-enumerating response.
- /reset-password: validates the one-time token and allows password reset; reset tokens expire after one hour and existing sessions are revoked.
- The reset email includes the account username and reset link, so one verified mailbox can recover both the username and password.
- Resend delivery is configured server-side only through RESEND_API_KEY and EMAIL_FROM. These secrets are not currently present in the branch-scoped Vercel Preview environment, so actual email delivery remains disabled until the user configures a verified sender and API key. No reset email was sent and no password was changed.

The Preview environment continues to use only the isolated Neon test branch. No production environment or data was changed.
