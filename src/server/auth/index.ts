import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db, schema } from "../db";
import {
  sendPasswordResetEmail,
  sendVerificationEmail as dispatchVerificationEmail,
} from "../email";

// Vercel exposes the stable production hostname and the per-deployment hostname.
// Without these, a deployment without BETTER_AUTH_URL would sign sessions for
// localhost and reject the real origin, breaking registration and login.
const vercelOrigins = [
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
  process.env.VERCEL_URL,
]
  .filter((host): host is string => Boolean(host))
  .map((host) => (host.startsWith("http") ? host : `https://${host}`));

const configuredAppUrl =
  process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL;

const appBaseURL =
  configuredAppUrl ||
  vercelOrigins[0] ||
  "http://localhost:3000";

const trustedOrigins = Array.from(
  new Set(
    [
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:3007",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3007",
      configuredAppUrl,
      process.env.NEXT_PUBLIC_APP_URL,
      ...vercelOrigins,
    ].filter((origin): origin is string => Boolean(origin))
  )
);

const isProduction = process.env.NODE_ENV === "production";
const isTestOrLocal = process.env.ALLOW_PGLITE_TEST === "true";
const isBuildPhase =
  process.env.NEXT_PHASE === "phase-production-build" ||
  process.env.npm_lifecycle_event === "build";

const resolvedSecret = process.env.BETTER_AUTH_SECRET;

if (
  isProduction &&
  !isTestOrLocal &&
  !isBuildPhase &&
  (!resolvedSecret ||
    resolvedSecret === "dev-secret-32-chars-minimum-qbitx-edtech-platform" ||
    resolvedSecret === "replace-with-a-random-32-character-secret-in-production")
) {
  throw new Error(
    "[QbitX Auth Security] FATAL: BETTER_AUTH_SECRET is missing or using an insecure default in production. Set a random 32+ character secret in production environment variables."
  );
}

if (!isProduction && !resolvedSecret) {
  console.warn(
    "[QbitX Auth] BETTER_AUTH_SECRET is not set in development. Using local development fallback secret."
  );
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    sendResetPassword: async ({ user, url }) => {
      await sendPasswordResetEmail(user.email, url, user.name);
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await dispatchVerificationEmail(user.email, url, user.name);
    },
    sendOnSignUp: process.env.REQUIRE_EMAIL_VERIFICATION_ON_SIGNUP === "true",
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      enabled: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "student",
        input: false, // Prevents client from escalating role via registration payload
      },
      status: {
        type: "string",
        defaultValue: "active",
        input: false,
      },
    },
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production" && process.env.ALLOW_PGLITE_TEST !== "true",
  },
  secret: process.env.BETTER_AUTH_SECRET || "dev-secret-32-chars-minimum-qbitx-edtech-platform",
  baseURL: appBaseURL,
  trustedOrigins,
});

export type Session = typeof auth.$Infer.Session;
export type User = typeof auth.$Infer.Session.user;
