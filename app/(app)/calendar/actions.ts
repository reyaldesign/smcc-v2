"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireWriter } from "@/lib/access";
import { db } from "@/lib/db";

export type CalState = { ok?: boolean; error?: string };

const NETWORKS = ["facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest", "googlebusiness"];

export async function addItem(_p: CalState, fd: FormData): Promise<CalState> {
  const { user, client } = await requireWriter();
  const f = z
    .object({
      day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      title: z.string().trim().max(140),
      notes: z.string().trim().max(1000),
      network: z.string(),
      idea_id: z.string(),
    })
    .safeParse(Object.fromEntries(fd));
  if (!f.success || Number.isNaN(Date.parse(f.data.day))) return { error: "Pick a date" };

  // The idea must belong to this client: never trust the id from the form.
  let ideaId: number | null = null;
  let title = f.data.title;
  if (f.data.idea_id) {
    const { rows } = await db.query("select id, title from ideas where id=$1 and client_id=$2", [Number(f.data.idea_id), client.id]);
    if (!rows[0]) return { error: "That idea was not found" };
    ideaId = rows[0].id;
    title ||= rows[0].title;
  }
  if (title.length < 3) return { error: "Add a title, or pick an idea" };

  await db.query("insert into calendar_items (client_id, day, title, network, idea_id, notes, created_by) values ($1,$2,$3,$4,$5,$6,$7)", [
    client.id, f.data.day, title, NETWORKS.includes(f.data.network) ? f.data.network : null, ideaId, f.data.notes, user.email,
  ]);
  revalidatePath("/calendar");
  return { ok: true };
}

export async function deleteItem(fd: FormData) {
  const { client } = await requireWriter();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  await db.query("delete from calendar_items where id=$1 and client_id=$2", [id, client.id]);
  revalidatePath("/calendar");
}
