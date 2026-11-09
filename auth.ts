import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"
import { PrismaAdapter } from "@auth/prisma-adapter"
import bcrypt from "bcryptjs"
import prisma from "@/lib/prisma"

// Extend NextAuth types to include the role field on session.user
declare module "next-auth" {
  interface Session {
    user: {
      id: string
      name?: string | null
      email?: string | null
      image?: string | null
      role: string
    }
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
  trustHost: true,
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email as string },
        })

        if (!user || !user.passwordHash) {
          return null
        }

        // Check if user is banned before allowing login
        if (user.isBanned) {
          throw new Error("Your account has been suspended. Contact support for help.")
        }

        const isValidPassword = await bcrypt.compare(
          credentials.password as string,
          user.passwordHash
        )

        if (!isValidPassword) {
          return null
        }

        return user
      },
    }),
  ],
  callbacks: {
    async session({ session, token }) {
      if (session.user && token) {
        session.user.id = token.sub as string
        session.user.role = (token.role as string) || "STUDENT"
        session.user.image = (token.picture as string) || (token.sub ? `/api/avatar/${token.sub}` : null)
      }
      return session
    },
    async jwt({ token, user }) {
      if (user) {
        // Initial sign-in: verify ban status & role
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id as string },
          select: { role: true, image: true, isBanned: true },
        })

        if (dbUser?.isBanned) {
          return null // Return null to completely drop/reject the session cookie
        }

        token.role = dbUser?.role ?? "STUDENT"
        token.picture = dbUser?.image ? `/api/avatar/${user.id}` : null
      } else if (token.sub) {
        // Subsequent token evaluation: verify user still exists and is not banned
        const dbUser = await prisma.user.findUnique({
          where: { id: token.sub },
          select: { role: true, image: true, isBanned: true },
        })

        if (!dbUser || dbUser.isBanned) {
          return null // Immediately signs user out if banned
        }

        token.role = dbUser.role
        token.picture = dbUser.image ? `/api/avatar/${token.sub}` : null
      }

      return token
    }
  },
})
