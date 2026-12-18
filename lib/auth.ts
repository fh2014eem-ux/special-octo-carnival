import { betterAuth } from "better-auth"
import { username } from "better-auth/plugins"
import { pool } from "@/lib/db"

export const auth = betterAuth({
  database: pool,
  // VERCEL_URL is deployment-specific. Prefer it so Preview auth never
  // builds callback URLs against the Production domain.
  baseURL:
    process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : process.env.V0_RUNTIME_URL),
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "مدخل بيانات",
        input: false,
      },
      branch: {
        type: "string",
        required: false,
        defaultValue: "الإدارة العامة",
        input: false,
      },
      active: {
        type: "boolean",
        required: false,
        defaultValue: true as boolean,
        input: false,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    // Accounts are provisioned by authorized administrators; public self-registration is disabled.
    disableSignUp: true,
    autoSignIn: true,
  },
  plugins: [username()],
  trustedOrigins: [
    ...(process.env.NODE_ENV === "development"
      ? [
          "http://localhost:3000",
          ...(process.env.V0_RUNTIME_URL ? [process.env.V0_RUNTIME_URL] : []),
          ...(process.env.V0_DEV_APP_URL ? [process.env.V0_DEV_APP_URL] : []),
          ...(process.env.V0_BUILD_URL ? [process.env.V0_BUILD_URL] : []),
          ...(process.env.V0_SANDBOX_URL ? [process.env.V0_SANDBOX_URL] : []),
        ]
      : []),
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
    ...(process.env.NODE_ENV === "production"
      ? [
          ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
          ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
            : []),
        ]
      : []),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  ...(process.env.NODE_ENV === "development"
    ? {
        advanced: {
          defaultCookieAttributes: {
            sameSite: "lax" as const,
            secure: false,
          },
        },
      }
    : {}),
})
