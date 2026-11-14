import NextAuth from "next-auth";
import type { Session } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { credentialsSchema } from "@/lib/validations";

/**
 * A JWT is otherwise trusted until it expires, so a disabled account or a demoted
 * admin would keep working on an open session. The jwt callback therefore re-reads
 * isActive/role from the database every SESSION_RECHECK_MS (5 minutes by default;
 * the smoke suite starts the server with 1000 to test propagation). An account
 * that is gone or disabled gets an empty token, which lib/dal.ts reads as "no
 * session" — the cookie stays, but every page and endpoint refuses it.
 */
const SESSION_RECHECK_MS = Number(process.env.SESSION_RECHECK_MS ?? 300_000);
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  // Behind a VPS reverse proxy the Host header is what Auth.js needs to build the
  // callback URL; without this it refuses to run in production.
  trustHost: true,
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
  pages: { signIn: "/auth/login" },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: { email: { label: "Email" }, password: { label: "Password" } },
      authorize: async (credentials) => {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
        });
        if (!user?.isActive) return null;

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) return null;

        return { id: user.id, email: user.email, name: user.name, role: user.role };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.checkedAt = Date.now();
        return token;
      }

      const checkedAt = typeof token.checkedAt === "number" ? token.checkedAt : 0;
      if (Date.now() - checkedAt < SESSION_RECHECK_MS) return token;

      const dbUser = token.id
        ? await prisma.user.findUnique({
            where: { id: String(token.id) },
            select: { isActive: true, role: true },
          })
        : null;
      if (!dbUser?.isActive) return {};

      token.role = dbUser.role;
      token.checkedAt = Date.now();
      // Auth.js types `token` with an index signature, so the claims declared in
      // types/next-auth.d.ts have to be read back through a cast.
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id ?? "");
        session.user.role = (token.role ?? "USER") as Session["user"]["role"];
      }
      return session;
    },
  },
});
