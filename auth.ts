import NextAuth, { CredentialsSignin } from "next-auth";
import type { Provider } from "next-auth/providers";
import type { Adapter } from "next-auth/adapters";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { headers } from "next/headers";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import {
  computeFreeFirstSemesterExpiry,
  hasActiveMembership,
} from "@/lib/membership";
import {
  canRoleUseEmail,
  extractSeuStudentId,
  isSeuStudentEmail,
  normalizeSeuEmail,
} from "@/lib/seu-identity";

class BannedAccountError extends CredentialsSignin {
  code = "account_suspended";
}

class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

class SeuStudentEmailRequiredError extends CredentialsSignin {
  code = "seu_student_email_required";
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
          authorization: {
            params: {
              prompt: "select_account",
            },
          },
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

      if (!canRoleUseEmail(user.role, user.email)) {
        throw new SeuStudentEmailRequiredError();
      }

      return user;
    },
  }),
];

const RECHECK_INTERVAL_MS = 30_000;

function createSeuPrismaAdapter(): Adapter {
  const baseAdapter = PrismaAdapter(prisma);
  return {
    ...baseAdapter,
    async createUser(data) {
      const normalizedEmail = normalizeSeuEmail(data.email || "");
      if (!isSeuStudentEmail(normalizedEmail)) {
        throw new Error("SEU_STUDENT_EMAIL_REQUIRED");
      }

      const studentId = extractSeuStudentId(normalizedEmail);
      let freeFirstSemesterEnabled = true;
      let semesterDurationDays = 120;
      try {
        const { getLiveMembershipConfig } = await import("@/lib/site-config");
        if (typeof getLiveMembershipConfig === "function") {
          const cfg = await getLiveMembershipConfig();
          freeFirstSemesterEnabled = Boolean(cfg.freeFirstSemesterEnabled);
          semesterDurationDays = cfg.semesterDurationDays;
        }
      } catch {
        // Fall back cleanly to free 1st semester defaults (120 days)
      }

      const membershipExpiresAt = freeFirstSemesterEnabled
        ? computeFreeFirstSemesterExpiry(semesterDurationDays)
        : null;

      return prisma.user.create({
        data: {
          name: data.name ?? null,
          email: normalizedEmail,
          emailVerified: data.emailVerified ?? null,
          image: data.image ?? null,
          studentId,
          membershipStatus: freeFirstSemesterEnabled ? "ACTIVE" : "UNPAID",
          membershipExpiresAt,
        },
      });
    },
    async getUserByEmail(email) {
      const normalized = normalizeSeuEmail(email);
      return prisma.user.findFirst({
        where: { email: { equals: normalized, mode: "insensitive" } },
      });
    },
  };
}

export const { handlers, auth } = NextAuth({
  adapter: createSeuPrismaAdapter(),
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
    async signIn({ user, account, profile }) {
      // Block banned accounts, enforce id@seu.edu.bd for students, and enforce registrations pause on OAuth.
      if (account?.provider && account.provider !== "credentials") {
        const lookupId = user.id;
        const lookupEmail = user.email ? normalizeSeuEmail(user.email) : "";
        if (!lookupId && !lookupEmail) {
          return "/login?error=SeuEmailRequired";
        }

        const existing = await prisma.user.findFirst({
          where: {
            OR: [
              ...(lookupId ? [{ id: lookupId }] : []),
              ...(lookupEmail
                ? [{ email: { equals: lookupEmail, mode: "insensitive" as const } }]
                : []),
            ],
          },
          select: { id: true, role: true, isBanned: true, email: true },
        });

        if (existing?.isBanned) {
          return "/login?error=AccountSuspended";
        }

        if (existing) {
          if (!canRoleUseEmail(existing.role, existing.email)) {
            return "/login?error=SeuEmailRequired";
          }
          return true;
        }

        // Brand-new OAuth sign-up (always STUDENT): must use verified id@seu.edu.bd email.
        if (!lookupEmail || !isSeuStudentEmail(lookupEmail)) {
          return "/login?error=SeuEmailRequired";
        }

        if (
          profile &&
          "email_verified" in profile &&
          profile.email_verified === false
        ) {
          return "/login?error=Verification";
        }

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

        const extractedStudentId = extractSeuStudentId(lookupEmail);
        if (extractedStudentId) {
          const existingByStudentId = await prisma.user.findUnique({
            where: { studentId: extractedStudentId },
            select: { id: true },
          });
          if (existingByStudentId) {
            return "/login?error=OAuthAccountNotLinked";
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
              email: true,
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

        if (!dbUser || dbUser.isBanned || !canRoleUseEmail(dbUser.role, dbUser.email)) {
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
