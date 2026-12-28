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
  canRoleUsePasswordAuth,
  extractSeuStudentId,
  isGoogleProfileVerifiedForSeu,
  isSeuStudentEmail,
  normalizeSeuEmail,
  SEU_STUDENT_EMAIL_DOMAIN,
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

class StudentGoogleOnlyError extends CredentialsSignin {
  code = "student_google_only";
}

// Precomputed valid bcrypt cost-12 hash used to equalize response time when a user does not exist.
const DUMMY_PASSWORD_HASH =
  "$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

// Extend NextAuth types to include role, membership & sessionVersion fields on session.user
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
      sessionVersion?: number;
    };
  }
}

export const isGoogleOAuthConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
);

export async function authorizeCredentials(
  credentials: Partial<Record<"email" | "password", unknown>> | undefined
) {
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
  const resolvedIp = resolveClientIp(requestHeaders);

  const rateLimitChecks = [
    checkPersistentRateLimit(`login-acct:${normalizedEmail}`, {
      maxRequests: 50,
      windowSeconds: 15 * 60,
    }),
  ];

  if (resolvedIp !== null) {
    rateLimitChecks.push(
      checkPersistentRateLimit(`login-ip:${resolvedIp}`, {
        maxRequests: 30,
        windowSeconds: 15 * 60,
      }),
      // Scope per-account attempts by (ip, email) so an attacker from one IP cannot lock out a victim globally.
      checkPersistentRateLimit(`login-pair:${resolvedIp}:${normalizedEmail}`, {
        maxRequests: 10,
        windowSeconds: 15 * 60,
      })
    );
  }

  const rateLimitResults = await Promise.all(rateLimitChecks);
  if (rateLimitResults.some((limit) => !limit.success)) {
    throw new RateLimitedError();
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: "insensitive" } },
  });

  // Always run bcrypt.compare so response timing stays constant regardless of account existence.
  const hashToCheck = user?.passwordHash || DUMMY_PASSWORD_HASH;
  const isValidPassword = await bcrypt.compare(credentials.password, hashToCheck);

  // Students must use verified SEU Google Workspace OAuth — never password login.
  // Throwing StudentGoogleOnlyError only for id@seu.edu.bd emails (whether existing or not)
  // and returning null for non-SEU emails avoids legacy personal-email account enumeration.
  if (!user) {
    if (isSeuStudentEmail(normalizedEmail)) {
      throw new StudentGoogleOnlyError();
    }
    return null;
  }

  if (!canRoleUsePasswordAuth(user.role)) {
    if (isSeuStudentEmail(normalizedEmail)) {
      throw new StudentGoogleOnlyError();
    }
    return null;
  }

  if (!user.passwordHash || !isValidPassword) {
    return null;
  }

  if (user.isBanned) {
    throw new BannedAccountError();
  }

  if (!canRoleUseEmail(user.role, user.email)) {
    throw new SeuStudentEmailRequiredError();
  }

  return user;
}

const providers: Provider[] = [
  ...(isGoogleOAuthConfigured
    ? [
        Google({
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          authorization: {
            params: {
              prompt: "select_account",
              hd: SEU_STUDENT_EMAIL_DOMAIN,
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
    authorize: authorizeCredentials,
  }),
];

const RECHECK_INTERVAL_MS = 30_000;

function extractEmailFromIdToken(idToken: string): string | null {
  const parts = idToken.split(".");
  if (parts.length < 2 || !parts[1]) return null;
  try {
    const decoded = Buffer.from(parts[1], "base64url").toString("utf8");
    const payload = JSON.parse(decoded) as { email?: unknown };
    return typeof payload.email === "string" && payload.email.trim()
      ? payload.email
      : null;
  } catch {
    return null;
  }
}

export function createSeuPrismaAdapter(): Adapter {
  const baseAdapter = PrismaAdapter(prisma);
  return {
    ...baseAdapter,
    async linkAccount(account) {
      if (!account.userId) {
        throw new Error("OAUTH_ACCOUNT_LINK_DENIED");
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: account.userId },
        select: {
          id: true,
          role: true,
          email: true,
          isBanned: true,
          accounts: {
            where: { provider: account.provider },
            select: { providerAccountId: true },
          },
        },
      });

      if (
        !targetUser ||
        targetUser.isBanned ||
        targetUser.role === "ADMIN" ||
        targetUser.role === "DRIVER" ||
        !isSeuStudentEmail(targetUser.email) ||
        (targetUser.accounts ?? []).some(
          (a) => a.providerAccountId !== account.providerAccountId
        )
      ) {
        throw new Error("OAUTH_ACCOUNT_LINK_DENIED");
      }

      if (account.provider === "google" && typeof account.id_token === "string") {
        const tokenEmail = extractEmailFromIdToken(account.id_token);
        if (
          !tokenEmail ||
          normalizeSeuEmail(tokenEmail) !== normalizeSeuEmail(targetUser.email)
        ) {
          throw new Error("OAUTH_ACCOUNT_LINK_DENIED");
        }
      }

      if (typeof baseAdapter.linkAccount !== "function") {
        throw new Error("OAUTH_ACCOUNT_LINK_DENIED");
      }
      await baseAdapter.linkAccount(account);
    },
    async createUser(data) {
      const normalizedEmail = normalizeSeuEmail(data.email || "");
      if (!isSeuStudentEmail(normalizedEmail)) {
        throw new Error("SEU_STUDENT_EMAIL_REQUIRED");
      }

      const studentId = extractSeuStudentId(normalizedEmail);
      let safeStudentId = studentId;
      if (studentId && typeof prisma.user.findUnique === "function") {
        const clash = await prisma.user.findUnique({
          where: { studentId },
          select: { id: true },
        });
        if (clash) {
          safeStudentId = null;
        }
      }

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
          emailVerified: data.emailVerified ?? new Date(),
          image: data.image ?? null,
          studentId: safeStudentId,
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

export interface OAuthSignInArgs {
  user: { email?: string | null; name?: string | null };
  account?: {
    provider?: string;
    providerAccountId?: string;
    type?: string;
    refresh_token?: string | null;
    access_token?: string | null;
    expires_at?: number | null;
    token_type?: string | null;
    scope?: string | null;
    id_token?: string | null;
    session_state?: unknown;
  } | null;
  profile?: { email?: unknown; email_verified?: unknown; hd?: unknown } | null;
}

export async function handleOAuthSignIn({
  user,
  account,
  profile,
}: OAuthSignInArgs): Promise<boolean | string> {
  // Enforce verified SEU Google Workspace OAuth for students, block banned accounts,
  // and safely migrate legacy password-registered students upon Google verification.
  if (!account?.provider || account.provider === "credentials") {
    return true;
  }

  const profileEmail =
    profile && typeof profile.email === "string" ? profile.email : user.email;
  const lookupEmail = profileEmail ? normalizeSeuEmail(profileEmail) : "";
  const extractedStudentId = extractSeuStudentId(lookupEmail);

  if (!lookupEmail) {
    return "/login?error=SeuEmailRequired";
  }

  // Require verified email from Google before touching any account.
  if (!profile || profile.email_verified !== true) {
    return "/login?error=Verification";
  }

  const existingLink = account.providerAccountId
    ? await prisma.account.findUnique({
        where: {
          provider_providerAccountId: {
            provider: account.provider,
            providerAccountId: account.providerAccountId,
          },
        },
        include: {
          user: {
            select: { id: true, role: true, isBanned: true, email: true },
          },
        },
      })
    : null;

  if (existingLink?.user) {
    if (existingLink.user.isBanned) {
      return "/login?error=AccountSuspended";
    }
    if (
      existingLink.user.role === "ADMIN" ||
      existingLink.user.role === "DRIVER"
    ) {
      return true;
    }
    if (
      !isSeuStudentEmail(lookupEmail) ||
      !isGoogleProfileVerifiedForSeu(profile) ||
      normalizeSeuEmail(existingLink.user.email) !== lookupEmail
    ) {
      return "/login?error=OAuthAccountNotLinked";
    }
    return true;
  }

  const matchingUsers = await prisma.user.findMany({
    where: {
      OR: [
        { email: { equals: lookupEmail, mode: "insensitive" as const } },
        ...(extractedStudentId ? [{ studentId: extractedStudentId }] : []),
      ],
    },
    select: {
      id: true,
      role: true,
      isBanned: true,
      email: true,
      studentId: true,
      passwordHash: true,
      name: true,
      accounts: { select: { id: true } },
    },
  });

  const emailMatch = matchingUsers.find(
    (u) => normalizeSeuEmail(u.email) === lookupEmail
  );
  const rawStudentIdMatch = extractedStudentId
    ? matchingUsers.find((u) => u.studentId === extractedStudentId)
    : undefined;
  const studentIdMatch =
    !emailMatch &&
    rawStudentIdMatch &&
    rawStudentIdMatch.role === "STUDENT" &&
    !rawStudentIdMatch.isBanned &&
    Array.isArray(rawStudentIdMatch.accounts) &&
    rawStudentIdMatch.accounts.length === 0 &&
    Boolean(rawStudentIdMatch.passwordHash) &&
    !isSeuStudentEmail(rawStudentIdMatch.email)
      ? rawStudentIdMatch
      : undefined;
  const existing = emailMatch ?? studentIdMatch ?? null;
  const studentIdOwnedByOtherRow = Boolean(
    existing && rawStudentIdMatch && rawStudentIdMatch.id !== existing.id
  );

  if (existing?.isBanned) {
    return "/login?error=AccountSuspended";
  }

  // Privileged accounts (ADMIN / DRIVER) never auto-link via email; they must
  // either already have this exact OAuth account linked or use password sign-in.
  if (existing && (existing.role === "ADMIN" || existing.role === "DRIVER")) {
    if (
      !account.providerAccountId ||
      !existingLink ||
      existingLink.userId !== existing.id
    ) {
      return "/login?error=OAuthAccountNotLinked";
    }
    return true;
  }

  // All STUDENT sign-ins (returning or brand-new) must pass BOTH:
  // 1. Valid numeric admission-year SEU student email (id@seu.edu.bd)
  // 2. Verified Google Workspace Hosted Domain (email_verified === true && hd === "seu.edu.bd")
  if (!isSeuStudentEmail(lookupEmail) || !extractedStudentId) {
    return "/login?error=SeuEmailRequired";
  }

  if (!isGoogleProfileVerifiedForSeu(profile)) {
    return "/login?error=SeuWorkspaceRequired";
  }

  if (existing) {
    if (account.providerAccountId) {
      const providerAccountId = account.providerAccountId;
      const provider = account.provider;

      if (existingLink && existingLink.userId !== existing.id) {
        return "/login?error=OAuthAccountNotLinked";
      }

      if (!existingLink) {
        // Verified SEU Google Workspace proves authoritative mailbox ownership:
        // atomically replace any stale OAuth links, link this verified Google account to
        // the legacy STUDENT record, clear any legacy passwordHash, and bump sessionVersion.
        try {
          await prisma.$transaction(async (tx) => {
            await tx.account.deleteMany({
              where: {
                userId: existing.id,
                NOT: { provider, providerAccountId },
              },
            });
            await tx.account.create({
              data: {
                userId: existing.id,
                type: account.type || "oidc",
                provider,
                providerAccountId,
                refresh_token: account.refresh_token ?? null,
                access_token: account.access_token ?? null,
                expires_at: account.expires_at ?? null,
                token_type: account.token_type ?? null,
                scope: account.scope ?? null,
                id_token: account.id_token ?? null,
                session_state:
                  typeof account.session_state === "string"
                    ? account.session_state
                    : null,
              },
            });
            await tx.user.update({
              where: { id: existing.id },
              data: {
                email: lookupEmail,
                emailVerified: new Date(),
                ...(existing.studentId || studentIdOwnedByOtherRow
                  ? {}
                  : { studentId: extractedStudentId }),
                passwordHash: null,
                sessionVersion: { increment: 1 },
                ...(!existing.name && user.name ? { name: user.name } : {}),
              },
            });
          });
        } catch (err) {
          // Handle concurrent double-click OAuth callback gracefully if the same
          // Google account was linked moments ago to this exact user.
          const isUniqueConflict =
            typeof err === "object" &&
            err !== null &&
            "code" in err &&
            (err as { code?: unknown }).code === "P2002";
          if (!isUniqueConflict) throw err;

          const racedAccount = await prisma.account.findUnique({
            where: {
              provider_providerAccountId: {
                provider,
                providerAccountId,
              },
            },
            select: { userId: true },
          });
          if (!racedAccount || racedAccount.userId !== existing.id) {
            return "/login?error=OAuthAccountNotLinked";
          }
        }
      }
    }
    return true;
  }

  // Brand-new STUDENT sign-up: enforce Admin registrations toggle.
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

  return true;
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
      return handleOAuthSignIn({ user, account, profile });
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
        session.user.sessionVersion =
          typeof token.sv === "number" ? token.sv : undefined;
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
          (typeof token.sv === "number"
            ? dbUser.sessionVersion !== token.sv
            : dbUser.sessionVersion > 0)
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
