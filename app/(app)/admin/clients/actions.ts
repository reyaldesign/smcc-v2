"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/access";
import { db } from "@/lib/db";

export type SaveState = { ok?: boolean; error?: string };

const text = z.string().trim().max(500);
const url = z.union([z.literal(""), z.url({ protocol: /^https?$/ })]).transform((v) => v || null);
const day = z.union([z.literal(""), z.iso.date()]).transform((v) => v || null);

const clientSchema = z.object({
  id: z.coerce.number().int().min(0).default(0),
  name: z.string().trim().min(1, "Name is required").max(120),
  industry: text,
  services: text,
  clickup_url: url,
  last_report_url: url,
  last_report_at: day,
  next_report_due: day,
});

const fail = (e: unknown): SaveState => ({ error: e instanceof z.ZodError ? e.issues[0].message : "Could not save" });

export async function saveClient(_prev: SaveState, fd: FormData): Promise<SaveState> {
  await requireAdmin();
  try {
    const c = clientSchema.parse(Object.fromEntries(fd));
    const v = [c.name, c.industry, c.services, c.clickup_url, c.last_report_url, c.last_report_at, c.next_report_due];
    if (c.id) {
      await db.query(
        "update clients set name=$2, industry=$3, services=$4, clickup_url=$5, last_report_url=$6, last_report_at=$7, next_report_due=$8 where id=$1",
        [c.id, ...v],
      );
    } else {
      await db.query(
        "insert into clients (name, industry, services, clickup_url, last_report_url, last_report_at, next_report_due) values ($1,$2,$3,$4,$5,$6,$7)",
        v,
      );
    }
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function archiveClient(fd: FormData) {
  await requireAdmin();
  await db.query("update clients set archived = not archived where id=$1", [Number(fd.get("id"))]);
  revalidatePath("/", "layout");
}

const accountSchema = z.object({
  client_id: z.coerce.number().int().positive(),
  network: z.enum(["facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest", "googlebusiness", "other"]),
  handle: z.string().trim().max(80).transform((v) => v.replace(/^@/, "")).refine((v) => /^[\w.-]*$/.test(v), "Handle has characters we cannot use"),
  metricool_blog_id: z.union([z.literal(""), z.string().regex(/^\d{1,15}$/, "Metricool brand ID is a number")]),
});

export async function saveAccount(_prev: SaveState, fd: FormData): Promise<SaveState> {
  await requireAdmin();
  try {
    const a = accountSchema.parse(Object.fromEntries(fd));
    await db.query(
      `insert into social_accounts (client_id, network, handle, metricool_blog_id) values ($1,$2,$3,$4)
       on conflict (client_id, network) do update set handle=excluded.handle, metricool_blog_id=excluded.metricool_blog_id`,
      [a.client_id, a.network, a.handle || null, a.metricool_blog_id || null],
    );
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeAccount(fd: FormData) {
  await requireAdmin();
  await db.query("delete from social_accounts where id=$1", [Number(fd.get("id"))]);
  revalidatePath("/", "layout");
}
