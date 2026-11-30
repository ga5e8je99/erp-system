import type { NextAuthConfig } from "next-auth";

/**
 * Edge-compatible Auth.js configuration for Next.js Middleware.
 * Does not import Node-only dependencies (Prisma, bcrypt, pino).
 */
export const authConfig: NextAuthConfig = {
  pages: {
    signIn: "/ar/login",
  },
  // Trust the deployment host (Vercel sets x-forwarded-host); without this the
  // middleware cannot resolve the public URL and falls back to localhost.
  trustHost: true,
  // Pin the cookie name/flags instead of deriving them from the request URL.
  // Auth.js derives the JWE encryption key from the cookie NAME as salt, so the
  // Edge middleware and the Node auth route MUST agree on it. When the two
  // runtimes disagreed (middleware fell back to http://localhost, the route
  // handler saw https), every session failed to decrypt in middleware and
  // logged-in users were bounced back to /login.
  useSecureCookies: process.env.NODE_ENV === "production",
  // Resolve the SAME secret in both runtimes. The Node auth route reads
  // env.AUTH_SECRET (with a local fallback); the Edge middleware reads the raw
  // process env. When only the Node side had a secret, the middleware could not
  // decrypt any session and every signed-in visitor was bounced to /login.
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt" },
  providers: [], // Credential provider attached in src/lib/auth.ts
  callbacks: {
    authorized({ auth }) {
      return Boolean(auth?.user);
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.permissions = user.permissions;
        token.locale = user.locale;
        token.refreshedAt = Date.now();
      }
      return token;
    },
    session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.permissions = token.permissions as string[];
        session.user.locale = token.locale as string;
      }
      return session;
    },
  },
};
