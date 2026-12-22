import NextAuth, { CredentialsSignin } from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { headers } from "next/headers";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import { hasActiveMembership } from "@/lib/membership";

class BannedAccountError extends CredentialsSignin {
  code = "account_suspended";
}

class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

// Precomputed valid bcrypt cost-12 hash used to equalize response time when a user does not exist.
const DUMMY_PASSWORD_HASH =
  "$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

// Extend NextAuth types to include role & membership fields on session.user
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      role: string;
      membershipStatus: string;
      membershipExpiresAt?: string | null;
      hasActiveMembership: boolean;
    };
  }
}

export const isGoogleOAuthConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

const providers: Provider[] = [
  ...(isGoogleOAuthConfigured
    ? [
        Google({
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        }),
      ]
    : []),
  Credentials({
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      if (
        typeof credentials?.email !== "string" ||
        typeof credentials?.password !== "string" ||
        !credentials.email.trim() ||
        !credentials.password
      ) {
        return null;
      }

      const normalizedEmail = credentials.email.trim().toLowerCase();
      if (normalizedEmail.length > 254 || credentials.password.length > 128) return null;

      const requestHeaders = await headers();
      const clientIp = resolveClientIp(requestHeaders) || "unknown";

      const ipLimit = await checkPersistentRateLimit(`login-ip:${clientIp}`, {
        maxRequests: 30,
        windowSeconds: 15 * 60,
      });
      // Scope per-account attempts by (ip, email) so an attacker from one IP cannot lock out a victim globally.
      const pairLimit = await checkPersistentRateLimit(
        `login-pair:${clientIp}:${normalizedEmail}`,
        {
          maxRequests: 10,
          windowSeconds: 15 * 60,
        }
      );
      if (!ipLimit.success || !pairLimit.success) {
        throw new RateLimitedError();
      }

      const user = await prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: "insensitive" } },
      });

      const hashToCheck = user?.passwordHash || DUMMY_PASSWORD_HASH;
      const isValidPassword = await bcrypt.compare(credentials.password, hashToCheck);

      if (!user || !user.passwordHash || !isValidPassword) {
        return null;
      }

      if (user.isBanned) {
        throw new BannedAccountError();
      }

      return user;
    },
  }),
];

const RECHECK_INTERVAL_MS = 30_000;

export const { handlers, auth } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt", maxAge: 14 * 24 * 60 * 60 },
  secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
  trustHost: Boolean(
    process.env.VERCEL ||
      process.env.AUTH_TRUST_HOST === "true" ||
      process.env.NODE_ENV !== "production"
  ),
  pages: { signIn: "/login", error: "/login" },
  providers,
  callbacks: {
    async signIn({ user, account }) {
      // Block banned accounts & enforce registrations pause before issuing an OAuth session token.
      if (account?.provider && account.provider !== "credentials") {
        const lookupId = user.id;
        const lookupEmail = user.email?.trim().toLowerCase();
        if (lookupId || lookupEmail) {
          const existing = await prisma.user.findFirst({
            where: {
              OR: [
                ...(lookupId ? [{ id: lookupId }] : []),
                ...(lookupEmail
                  ? [{ email: { equals: lookupEmail, mode: "insensitive" as const } }]
                  : []),
              ],
            },
            select: { isBanned: true },
          });
          if (existing?.isBanned) {
            return "/login?error=AccountSuspended";
          }
          if (!existing) {
            try {
              const { getLiveAppSettings } = await import("@/lib/site-config");
              if (typeof getLiveAppSettings === "function") {
                const appSettings = await getLiveAppSettings();
                if (!appSettings.features.registrations) {
                  return "/login?error=RegistrationsPaused";
                }
              }
            } catch {
              // Fail open only if config loader unavailable in non-runtime tests
            }
          }
        }
      }
      return true;
    },
    async session({ session, token }) {
      if (session.user && token) {
        const role = (token.role as string) || "STUDENT";
        const membershipStatus = (token.membershipStatus as string) || "UNPAID";
        const membershipExpiresAt = (token.membershipExpiresAt as string | null) ?? null;
        session.user.id = token.sub as string;
        session.user.role = role;
        session.user.image = (token.picture as string | null) ?? null;
        session.user.membershipStatus = membershipStatus;
        session.user.membershipExpiresAt = membershipExpiresAt;
        session.user.hasActiveMembership = hasActiveMembership(
          role,
          membershipStatus,
          membershipExpiresAt
        );
      }
      return session;
    },
    async jwt({ token, user, trigger }) {
      const now = Date.now();
      const shouldQueryDb =
        Boolean(user) ||
        trigger === "update" ||
        typeof token.checkedAt !== "number" ||
        now - (token.checkedAt as number) > RECHECK_INTERVAL_MS;

      const userId = (user?.id as string | undefined) || token.sub;
      if (userId && shouldQueryDb) {
        let dbUser;
        try {
          dbUser = await prisma.user.findUnique({
            where: { id: userId },
            select: {
              role: true,
              image: true,
              isBanned: true,
              sessionVersion: true,
              updatedAt: true,
              membershipStatus: true,
              membershipExpiresAt: true,
            },
          });
        } catch (error) {
          console.error("Session user refresh failed:", error);
          // Fail closed on initial sign-in or unverified token so raw user.image never enters JWT
          // and ADMIN/DRIVER accounts are never silently downgraded to UNPAID STUDENT.
          if (Boolean(user) || typeof token.checkedAt !== "number") {
            return null;
          }
          return token;
        }

        if (!dbUser || dbUser.isBanned) {
          return null;
        }

        if (
          !user &&
          typeof token.sv === "number" &&
          dbUser.sessionVersion !== token.sv
        ) {
          return null;
        }

        token.sv = dbUser.sessionVersion;
        token.role = dbUser.role;
        token.membershipStatus = dbUser.membershipStatus;
        token.membershipExpiresAt = dbUser.membershipExpiresAt
          ? dbUser.membershipExpiresAt.toISOString()
          : null;
        token.picture = dbUser.image
          ? `/api/avatar/${userId}?v=${dbUser.updatedAt.getTime()}`
          : null;
        token.checkedAt = now;
      }

      return token;
    },
  },
});
