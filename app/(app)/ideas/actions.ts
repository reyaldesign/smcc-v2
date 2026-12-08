"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ask } from "@/lib/ai";
import { requireWriter } from "@/lib/access";
import { db } from "@/lib/db";
import { STATUS_IDS } from "@/lib/ideas";

export type IdeaState = { ok?: boolean; error?: string; note?: string };

const NETWORKS = ["facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest", "googlebusiness"];
const network = z.string().transform((v) => (NETWORKS.includes(v) ? v : null));

// Plain text for comparing: lower case, no punctuation.
const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Brand check on one idea: avoided words, em dashes, the "X is not Y. Z" construction, and hooks the client already posted.
function brandFlags(text: string, avoid: string[], posted: string[] = []) {
  const p = plain(text);
  const flags = avoid
    .filter((w) => w && ` ${p} `.includes(` ${plain(w)} `))
    .map((w) => `Uses "${w}", which the brand profile says to avoid`);
  if (text.includes(String.fromCharCode(8212))) flags.push("Has an em dash");
  if (/\b(is not|isn't|are not|aren't)\b[^.?!]{1,80}[.,]\s*(it's|it is|its|but|[A-Z])/.test(text)) flags.push("Looks like a not-this-but-that line. Say the point plainly");
  const dup = posted.find((c) => p.includes(c));
  if (dup) flags.push(`Reuses a hook already posted: "${dup}"`);
  return flags;
}

// First words of every caption this client already posted, to catch ideas that repeat them.
async function postedHooks(clientId: number): Promise<string[]> {
  const { rows } = await db.query("select caption from posts where client_id=$1 and caption <> '' limit 500", [clientId]);
  return [...new Set(rows.map((r) => plain(String(r.caption)).slice(0, 45).trim()).filter((c) => c.length >= 25))];
}

async function avoidWords(clientId: number): Promise<string[]> {
  const { rows } = await db.query("select words_avoid from brand_profiles where client_id=$1", [clientId]);
  return rows[0]?.words_avoid ?? [];
}

export async function addIdea(_p: IdeaState, fd: FormData): Promise<IdeaState> {
  const { user, client } = await requireWriter();
  const f = z.object({ title: z.string().trim().min(3).max(140), notes: z.string().trim().max(1000), network }).safeParse(Object.fromEntries(fd));
  if (!f.success) return { error: "Give the idea a title of at least 3 characters" };
  const flags = brandFlags(`${f.data.title} ${f.data.notes}`, await avoidWords(client.id), await postedHooks(client.id));
  await db.query("insert into ideas (client_id, title, notes, network, flags, created_by) values ($1,$2,$3,$4,$5,$6)", [
    client.id, f.data.title, f.data.notes, f.data.network, flags, user.email,
  ]);
  revalidatePath("/ideas");
  return { ok: true };
}

export async function moveIdea(fd: FormData) {
  const { client } = await requireWriter();
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  if (!Number.isInteger(id) || !STATUS_IDS.includes(status)) return;
  await db.query("update ideas set status=$1 where id=$2 and client_id=$3", [status, id, client.id]);
  revalidatePath("/ideas");
}

export async function deleteIdea(fd: FormData) {
  const { client } = await requireWriter();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  await db.query("delete from ideas where id=$1 and client_id=$2", [id, client.id]);
  revalidatePath("/ideas");
}

const Out = z.array(z.object({ title: z.string().min(3).max(140), notes: z.string().max(1000), network: z.string().optional() }));

export async function generateIdeas(_p: IdeaState, fd: FormData): Promise<IdeaState> {
  const { user, client } = await requireWriter();
  const f = z.object({ count: z.coerce.number().int().min(1).max(8), focus: z.string().trim().max(300), network }).safeParse(Object.fromEntries(fd));
  if (!f.success) return { error: "Check the number of ideas (1 to 8)" };

  const [{ rows: bp }, { rows: top }, { rows: recent }] = await Promise.all([
    db.query("select * from brand_profiles where client_id=$1", [client.id]),
    db.query(
      `select network, left(caption, 220) as caption from posts
       where client_id=$1 and caption <> '' and published_at > now() - interval '120 days'
       order by coalesce(likes,0)+coalesce(comments,0)+coalesce(shares,0)+coalesce(saves,0) desc limit 5`,
      [client.id],
    ),
    db.query("select title from ideas where client_id=$1 order by id desc limit 30", [client.id]),
  ]);
  const { rows: research } = await db.query(
    "select format, topic, hook, our_take from research_notes where client_id=$1 and we_do_it <> 'yes' order by id desc limit 10",
    [client.id],
  );
  const p = bp[0];
  if (!p) return { error: "Fill in the Brand profile first, so the ideas follow the brand" };

  const brand = [
    ["Voice", p.voice], ["Tone", p.tone], ["Audience", p.audience], ["Call to action style", p.cta_style],
    ["Words to use", (p.words_use ?? []).join(", ")], ["Words to avoid", (p.words_avoid ?? []).join(", ")],
    ["Do's", p.dos], ["Don'ts", p.donts],
  ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");

  const system =
    "You are a social media strategist for one client at a design and marketing studio. Write post ideas that fit the client's brand profile and never use its avoided words. " +
    "Use only the facts given. Do not invent statistics, offers, prices, dates, testimonials or numbers, even in jokes. "
    + "Never say a thing is not X and then what it is (no \"X is not Y. It is Z\" lines). "
    + "The best posts are examples of what works: copy the pattern, never their hooks, topics or wording. Every idea must be new. " +
    'Reply with only a JSON array of objects: [{"title": "...", "notes": "angle, format and a one-line hook", "network": "facebook|instagram|tiktok|youtube|linkedin|pinterest|googlebusiness"}]. ' +
    "Plain language, no em dashes.";
  const prompt = [
    `Client: ${client.name}`,
    client.industry && `Industry: ${client.industry}`,
    client.services && `What they sell: ${client.services}`,
    `Networks they use: ${client.networks.join(", ") || "not set"}`,
    `\nBrand profile:\n${brand}`,
    top.length && `\nTheir best recent posts (patterns that work, do not reuse these hooks or topics):\n${top.map((t) => `- [${t.network}] ${t.caption}`).join("\n")}`,
    recent.length && `\nIdeas already on the board (do not repeat):\n${recent.map((r) => `- ${r.title}`).join("\n")}`,
    research.length && `\nResearch on what competitors do that this client does not do yet (adapt in the client's own voice and angle, never copy):\n${research.map((r) => `- ${r.format}: ${r.topic}. Hook: ${r.hook}. Our take: ${r.our_take}`).join("\n")}`,
    f.data.focus && `\nFocus for this batch: ${f.data.focus}`,
    f.data.network && `Platform: ${f.data.network} only`,
    `\nWrite ${f.data.count} ideas.`,
  ].filter(Boolean).join("\n");

  let ideas: z.infer<typeof Out>;
  try {
    const text = await ask(system, prompt);
    ideas = Out.parse(JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)));
  } catch (e) {
    return { error: e instanceof SyntaxError || e instanceof z.ZodError ? "The reply could not be read. Try again." : (e as Error).message };
  }

  const avoid: string[] = p.words_avoid ?? [];
  const posted = await postedHooks(client.id);
  const batch = ideas.slice(0, f.data.count);
  for (const i of batch) {
    const net = f.data.network ?? (NETWORKS.includes(i.network ?? "") ? i.network! : null);
    await db.query("insert into ideas (client_id, title, notes, network, source, flags, created_by) values ($1,$2,$3,$4,'ai',$5,$6)", [
      client.id, i.title, i.notes, net, brandFlags(`${i.title} ${i.notes}`, avoid, posted), user.email,
    ]);
  }
  revalidatePath("/ideas");
  return { ok: true, note: `${batch.length} ideas added` };
}
