import NextAuth, { CredentialsSignin } from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { headers } from "next/headers";
import { checkPersistentRateLimit } from "@/lib/rate-limit";

class BannedAccountError extends CredentialsSignin {
  code = "account_suspended";
}

// Extend NextAuth types to include the role field on session.user
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      role: string;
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
      if (credentials.password.length > 128) return null;

      const requestHeaders = await headers();
      const clientIp =
        (process.env.VERCEL
          ? requestHeaders.get("x-vercel-forwarded-for")?.split(",").at(-1)?.trim()
          : null) || null;
      const ipLimit = clientIp
        ? await checkPersistentRateLimit(`login-ip:${clientIp}`, {
            maxRequests: 30,
            windowSeconds: 15 * 60,
          })
        : { success: true };
      const emailLimit = await checkPersistentRateLimit(`login-email:${normalizedEmail}`, {
        maxRequests: 10,
        windowSeconds: 15 * 60,
      });
      if (!ipLimit.success || !emailLimit.success) return null;

      const user = await prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: "insensitive" } },
      });

      if (!user || !user.passwordHash) {
        return null;
      }

      const isValidPassword = await bcrypt.compare(
        credentials.password,
        user.passwordHash
      );

      if (!isValidPassword) {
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

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
  trustHost: true,
  pages: { signIn: "/login", error: "/login" },
  providers,
  callbacks: {
    async session({ session, token }) {
      if (session.user && token) {
        session.user.id = token.sub as string;
        session.user.role = (token.role as string) || "STUDENT";
        session.user.image = (token.picture as string | null) ?? null;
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
            select: { role: true, image: true, isBanned: true, updatedAt: true },
          });
        } catch (error) {
          console.error("Session user refresh failed:", error);
          return token;
        }

        if (!dbUser || dbUser.isBanned) {
          return null;
        }

        token.role = dbUser.role;
        token.picture = dbUser.image
          ? `/api/avatar/${userId}?v=${dbUser.updatedAt.getTime()}`
          : null;
        token.checkedAt = now;
      }

      return token;
    },
  },
});
