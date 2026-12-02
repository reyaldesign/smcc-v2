import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export type User = { id: number; role: "admin" | "team" | "viewer"; email: string; name: string };
export type Client = { id: number; name: string; industry: string; services: string; image: string | null; networks: string[] };

// Call at the top of every page, layout and server action: layouts alone do not protect actions.
export async function requireUser(): Promise<User> {
  const s = await auth();
  if (!s?.user?.id) redirect("/login");
  return s.user;
}

export async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== "admin") notFound();
  return u;
}

// The clients this person may open. This one query is the wall between clients:
// every page and action finds its client through here, never by a bare id.
export async function clientsFor(u: User): Promise<Client[]> {
  const { rows } = await db.query(
    u.role === "admin"
      ? "select c.id, c.name, c.industry, c.services, c.image, coalesce((select array_agg(s.network order by s.network) from social_accounts s where s.client_id = c.id), '{}') as networks from clients c where not c.archived order by c.name"
      : `select c.id, c.name, c.industry, c.services, c.image, coalesce((select array_agg(s.network order by s.network) from social_accounts s where s.client_id = c.id), '{}') as networks from clients c
           join client_access a on a.client_id = c.id and a.user_id = $1
          where not c.archived order by c.name`,
    u.role === "admin" ? [] : [u.id],
  );
  return rows;
}

// The client the person has open: the one in their cookie if they still have access, otherwise the first.
export async function currentClient(u: User): Promise<{ client: Client | null; all: Client[] }> {
  const all = await clientsFor(u);
  const want = Number((await cookies()).get("client")?.value);
  return { client: all.find((c) => c.id === want) ?? all[0] ?? null, all };
}

// For pages that work inside one client. Sends the person to the start page if they have none.
export async function requireClient() {
  const user = await requireUser();
  const { client, all } = await currentClient(user);
  if (!client) redirect("/");
  return { user, client, all };
}

// For actions that change client data: viewers may look but not edit.
export async function requireWriter() {
  const ctx = await requireClient();
  if (ctx.user.role === "viewer") throw new Error("Your role is view only");
  return ctx;
}
