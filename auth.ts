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
      if (session.user) {
        session.user.id = token.sub as string
        session.user.role = token.role as string
      }
      return session
    },
    async jwt({ token, user }) {
      if (user) {
        // Initial sign-in
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id as string },
          select: { role: true, image: true },
        })
        token.role = dbUser?.role ?? "STUDENT"
        token.picture = dbUser?.image ?? token.picture
      } else if (token.sub) {
        // On subsequent requests, we can occasionally sync, but for MVP we just use token.picture.
        // If they update profile, they can sign out/in, or we can use useSession({update}) in the client.
        // We'll rely on useSession({ update }) in ProfileClient.tsx.
      }
      return token
    }
  },
})
