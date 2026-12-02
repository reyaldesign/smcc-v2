import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { db } from "@/lib/db";
import { checkPassword, hashPassword } from "@/lib/password";

const domain = (process.env.ALLOWED_EMAIL_DOMAIN ?? "reyaldesign.com").toLowerCase();
export const googleEnabled = !!process.env.AUTH_GOOGLE_ID;

type Role = "admin" | "team" | "viewer";

declare module "next-auth" {
  interface Session {
    user: { id: number; role: Role; email: string; name: string };
  }
}

// Invite only: a person can sign in (with a password or with Google) only if an admin added their email here.
async function userByEmail(email: string) {
  const { rows } = await db.query("select id, email, name, role, active, password_hash from users where lower(email)=lower($1)", [email]);
  return rows[0] as { id: number; email: string; name: string; role: Role; active: boolean; password_hash: string | null } | undefined;
}

// First run on an empty database: create the first admin from ADMIN_EMAIL and ADMIN_PASSWORD, once.
async function bootstrapAdmin(email: string, password: string) {
  const want = process.env.ADMIN_EMAIL?.toLowerCase();
  if (!want || email.toLowerCase() !== want || password !== process.env.ADMIN_PASSWORD) return;
  const { rows } = await db.query("select count(*)::int n from users");
  if (rows[0].n > 0) return;
  await db.query("insert into users (email, name, password_hash, role) values ($1, 'Admin', $2, 'admin')", [want, await hashPassword(password)]);
}

const providers: Provider[] = [
  Credentials({
    credentials: { email: {}, password: {} },
    async authorize(c) {
      const email = String(c.email ?? "").trim();
      const password = String(c.password ?? "");
      if (!email || !password) return null;
      await bootstrapAdmin(email, password);
      const u = await userByEmail(email);
      // Always run the hash check, so an unknown email takes as long as a wrong password.
      const ok = await checkPassword(password, u?.password_hash ?? "00:00");
      if (!u || !u.active || !ok) return null;
      await db.query("update users set last_login=now() where id=$1", [u.id]);
      return { id: String(u.id), email: u.email, name: u.name };
    },
  }),
];
if (googleEnabled) providers.push(Google({ authorization: { params: { hd: domain } } }));

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider === "credentials") return true;
      // Google: verified address on our domain, and already invited.
      if (profile?.email_verified !== true || typeof profile.email !== "string") return false;
      if (!profile.email.toLowerCase().endsWith(`@${domain}`)) return false;
      const u = await userByEmail(profile.email);
      return !!u?.active;
    },
    // Role and id are read fresh from the database on every request, so removing a person or changing a role takes effect at once.
    async session({ session }) {
      const u = session.user?.email ? await userByEmail(session.user.email) : undefined;
      if (!u || !u.active) return { ...session, user: undefined as never };
      return { ...session, user: { id: u.id, role: u.role, email: u.email, name: u.name } };
    },
  },
});
