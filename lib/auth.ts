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
    // Public HTTP sign-up is blocked in the auth route; account creation uses the guarded server API.
    disableSignUp: false,
    autoSignIn: false,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      const apiKey = process.env.RESEND_API_KEY
      const from = process.env.EMAIL_FROM
      if (!apiKey || !from) {
        throw new Error("Password reset email delivery is not configured.")
      }

      // Better Auth's reset callback type omits fields added by the username plugin.
      // Read the username from the same authenticated PostgreSQL user record instead
      // of relying on an unsafe type assertion.
      let usernameLine = ""
      try {
        const usernameResult = await pool.query<{ username: string }>(
          'SELECT "username" FROM "user" WHERE "email" = $1 LIMIT 1',
          [user.email],
        )
        const accountUsername = usernameResult.rows[0]?.username
        if (accountUsername) usernameLine = `اسم المستخدم: ${accountUsername}`
      } catch {
        // Password recovery must still work if the optional username lookup fails.
      }

      const text = [
        `مرحباً ${user.name}،`,
        usernameLine,
        "تلقينا طلباً لاستعادة حسابك في نظام الشكاوى والبلاغات.",
        `لإعادة تعيين كلمة المرور افتح الرابط التالي خلال ساعة واحدة: ${url}`,
        "إذا لم تطلب هذه الرسالة، فتجاهلها. لن تتغير كلمة المرور دون استخدام الرابط.",
      ].filter(Boolean).join("\n")

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [user.email],
          subject: "استعادة حساب نظام الشكاوى والبلاغات",
          text,
        }),
        cache: "no-store",
      })
      if (!response.ok) {
        throw new Error("Password reset email delivery failed.")
      }
    },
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
