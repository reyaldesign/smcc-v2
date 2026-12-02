"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/access";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";

export type SaveState = { ok?: boolean; error?: string };

const base = {
  name: z.string().trim().min(1, "Name is required").max(120),
  role: z.enum(["admin", "team", "viewer"]),
  password: z.union([z.literal(""), z.string().min(10, "Password needs at least 10 characters").max(200)]),
};
const createSchema = z.object({ ...base, email: z.email("Enter a valid email").max(200) });
const updateSchema = z.object({ ...base, id: z.coerce.number().int().positive() });

const fail = (e: unknown): SaveState => ({ error: e instanceof z.ZodError ? e.issues[0].message : "Could not save" });
const ids = (fd: FormData) => fd.getAll("client").map(Number).filter((n) => Number.isInteger(n) && n > 0);

export async function createUser(_prev: SaveState, fd: FormData): Promise<SaveState> {
  await requireAdmin();
  try {
    const u = createSchema.parse(Object.fromEntries(fd));
    if (!u.password) return { error: "Set a first password (they can sign in with Google later without it)" };
    const { rows } = await db.query(
      "insert into users (email, name, role, password_hash) values (lower($1), $2, $3, $4) on conflict do nothing returning id",
      [u.email, u.name, u.role, await hashPassword(u.password)],
    );
    if (!rows[0]) return { error: "That email already has an account" };
    for (const c of ids(fd)) await db.query("insert into client_access (user_id, client_id) values ($1,$2) on conflict do nothing", [rows[0].id, c]);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateUser(_prev: SaveState, fd: FormData): Promise<SaveState> {
  const me = await requireAdmin();
  try {
    const u = updateSchema.parse(Object.fromEntries(fd));
    const active = fd.get("active") === "on";
    // Stop an admin locking themselves out.
    if (u.id === me.id && (u.role !== "admin" || !active)) return { error: "You cannot remove your own admin access" };
    await db.query("update users set name=$2, role=$3, active=$4 where id=$1", [u.id, u.name, u.role, active]);
    if (u.password) await db.query("update users set password_hash=$2 where id=$1", [u.id, await hashPassword(u.password)]);
    await db.query("delete from client_access where user_id=$1", [u.id]);
    for (const c of ids(fd)) await db.query("insert into client_access (user_id, client_id) values ($1,$2) on conflict do nothing", [u.id, c]);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
