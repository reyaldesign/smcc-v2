"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ask } from "@/lib/ai";
import { fetchCompetitor, RESEARCH_NETWORKS } from "@/lib/apify";
import { requireWriter } from "@/lib/access";
import { fetchThumb } from "@/lib/thumb";
import { db } from "@/lib/db";

export type ResState = { ok?: boolean; error?: string; note?: string };

// "@name", "name" or a profile link all become "name". Anything else is refused, so it can never end up in a URL.
const handle = z
  .string()
  .trim()
  .transform((v) => v.replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\/@?/i, "").replace(/^@/, "").replace(/[/?#].*$/, ""))
  .refine((v) => /^[A-Za-z0-9._]{1,60}$/.test(v));

// "https://www.Example.com/about", "www.example.com" or "example.com" all become "example.com".
const site = z
  .string()
  .trim()
  .transform((v) => v.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[/?#].*$/, "").toLowerCase())
  .refine((v) => v.length <= 100 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v));

export async function addCompetitor(_p: ResState, fd: FormData): Promise<ResState> {
  const { user, client } = await requireWriter();
  const net = z.enum(RESEARCH_NETWORKS).safeParse(fd.get("network"));
  const f = z
    .object({ handle: net.data === "website" ? site : handle, name: z.string().trim().max(80) })
    .safeParse(Object.fromEntries(fd));
  if (!net.success || !f.success) return { error: net.data === "website" ? "Enter a website like example.com" : "Pick a network and enter a handle like @example" };
  const f2 = { data: { network: net.data, handle: f.data.handle, name: f.data.name } };
  await db.query(
    `insert into competitors (client_id, network, handle, name, created_by) values ($1,$2,lower($3),$4,$5)
     on conflict (client_id, network, handle) do update set name = excluded.name`,
    [client.id, f2.data.network, f2.data.handle, f2.data.name, user.email],
  );
  revalidatePath("/research");
  return { ok: true, note: "Added" };
}

export async function removeCompetitor(fd: FormData) {
  const { client } = await requireWriter();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  await db.query("delete from competitors where id=$1 and client_id=$2", [id, client.id]);
  revalidatePath("/research");
}

// Fetches every competitor of this client one after another, so one failure does not stop the rest.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function runResearch(_prev?: ResState): Promise<ResState> {
  const { client } = await requireWriter();
  const { rows: comps } = await db.query("select id, network, handle from competitors where client_id=$1 order by id", [client.id]);
  if (comps.length === 0) return { error: "Add at least one competitor first" };

  let posts = 0;
  const errors: string[] = [];
  for (const c of comps) {
    try {
      const got = await fetchCompetitor(c.network, c.handle);
      await db.query("update competitors set followers=$1, fetched_at=now() where id=$2 and client_id=$3", [got.followers, c.id, client.id]);
      for (const p of got.posts) {
        await db.query(
          `insert into competitor_posts (client_id, competitor_id, network, url, kind, published_at, caption, image, views, likes, comments, shares, saves, duration)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           on conflict (client_id, url) do update set views=excluded.views, likes=excluded.likes, comments=excluded.comments,
             shares=excluded.shares, saves=excluded.saves, fetched_at=now()`,
          [client.id, c.id, c.network, p.url, p.kind, p.published_at, p.caption, p.image, p.views, p.likes, p.comments, p.shares, p.saves, p.duration],
        );
      }
      posts += got.posts.length;

      // Keep our own copy of the pictures now, while the scraper's links still work. Five at a time.
      const { rows: need } = await db.query(
        "select id, image from competitor_posts where client_id=$1 and competitor_id=$2 and image is not null and image_data is null order by published_at desc nulls last limit 30",
        [client.id, c.id],
      );
      for (let i = 0; i < need.length; i += 5) {
        await Promise.all(
          need.slice(i, i + 5).map(async (r) => {
            const t = await fetchThumb(r.image);
            if (t) await db.query("update competitor_posts set image_data=$1, image_type=$2 where id=$3 and client_id=$4", [t.data, t.type, r.id, client.id]);
          }),
        );
      }
    } catch (e) {
      errors.push(`${c.network} ${c.network === "website" ? c.handle : `@${c.handle}`}: ${(e as Error).message}`);
    }
  }
  revalidatePath("/research");
  if (posts === 0 && errors.length) return { error: errors.join(" | ") };
  return { ok: true, note: `${posts} posts from ${comps.length - errors.length} of ${comps.length} competitors${errors.length ? `. Failed: ${errors.join(" | ")}` : ""}` };
}

const Study = z.object({
  format: z.string().max(200),
  topic: z.string().max(300),
  hook: z.string().max(400),
  why_it_works: z.string().max(800),
  we_do_it: z.enum(["yes", "partly", "no"]),
  our_take: z.string().max(800),
});

// Reads one competitor post, says why it worked, checks it against what this client already posts, and saves it to the library.
export async function studyPost(fd: FormData) {
  const { user, client } = await requireWriter();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;

  const { rows } = await db.query(
    `select p.*, c.handle, c.followers from competitor_posts p join competitors c on c.id=p.competitor_id
     where p.id=$1 and p.client_id=$2`,
    [id, client.id],
  );
  const p = rows[0];
  if (!p) return;
  if ((await db.query("select 1 from research_notes where post_id=$1 and client_id=$2", [id, client.id])).rowCount) return;

  const [{ rows: bp }, { rows: own }] = await Promise.all([
    db.query("select voice, tone, audience from brand_profiles where client_id=$1", [client.id]),
    db.query("select left(caption, 160) as c from posts where client_id=$1 and caption <> '' order by published_at desc limit 25", [client.id]),
  ]);

  const system =
    "You are a social media analyst. You are given one competitor post, with its numbers, and what the client has recently posted. " +
    "You can only see the caption and the numbers, not the image or video, so say what you can tell from them and do not describe visuals you cannot see. " +
    "Do not invent facts. Plain language, no em dashes, no not-this-but-that lines. " +
    'Reply with only JSON: {"format": "short label, for example reel, carousel, talking head, meme", "topic": "what it is about", "hook": "the opening line or idea that grabs attention", ' +
    '"why_it_works": "one or two sentences tied to the numbers", "we_do_it": "yes if the client already posts this kind of thing, partly, or no", ' +
    '"our_take": "how the client could make its own version in its own voice. Never a copy."}';
  const prompt = [
    p.kind === "page"
      ? `Competitor website: ${p.handle}. This is one of its web pages, not a social post: there are no numbers. Read format as the type of page (home, service, pricing, blog...), hook as its headline or positioning, and why_it_works as what the page does well to win customers (message, offer, proof, call to action).`
      : `Competitor: @${p.handle} on ${p.network}${p.followers ? `, ${p.followers} followers` : ""}`,
    p.kind === "page"
      ? `Page address: ${p.url}`
      : `Post: ${p.kind}, published ${p.published_at ? new Date(p.published_at).toISOString().slice(0, 10) : "unknown"}`,
    p.kind !== "page" && `Numbers: views ${p.views ?? "n/a"}, likes ${p.likes ?? "n/a"}, comments ${p.comments ?? "n/a"}, shares ${p.shares ?? "n/a"}, saves ${p.saves ?? "n/a"}`,
    `${p.kind === "page" ? "Page text" : "Caption"}: ${String(p.caption).slice(0, 1500) || "(none)"}`,
    `\nClient: ${client.name}. ${client.industry ?? ""} ${client.services ?? ""}`,
    bp[0] && `Client voice: ${bp[0].voice} Tone: ${bp[0].tone} Audience: ${bp[0].audience}`,
    own.length && `Client's recent posts:\n${own.map((o) => `- ${o.c}`).join("\n")}`,
  ].filter(Boolean).join("\n");

  let out: z.infer<typeof Study>;
  try {
    const text = await ask(system, prompt, 900);
    out = Study.parse(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
  } catch {
    return; // nothing saved: the button is still there to try again
  }
  await db.query(
    `insert into research_notes (client_id, competitor_id, post_id, network, post_url, format, topic, hook, why_it_works, we_do_it, our_take, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [client.id, p.competitor_id, id, p.network, p.url, out.format, out.topic, out.hook, out.why_it_works, out.we_do_it, out.our_take, user.email],
  );
  revalidatePath("/research");
}

export async function deleteNote(fd: FormData) {
  const { client } = await requireWriter();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  await db.query("delete from research_notes where id=$1 and client_id=$2", [id, client.id]);
  revalidatePath("/research");
}

// A study note becomes an idea on the Ideas board, tagged as coming from research.
export async function noteToIdea(fd: FormData) {
  const { user, client } = await requireWriter();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return;
  const { rows } = await db.query("select * from research_notes where id=$1 and client_id=$2", [id, client.id]);
  const n = rows[0];
  if (!n || !n.our_take) return;
  const net = ["instagram", "tiktok"].includes(n.network) ? n.network : null;
  await db.query("insert into ideas (client_id, title, notes, network, source, created_by) values ($1,$2,$3,$4,'research',$5)", [
    client.id, String(n.topic || n.format).slice(0, 140), `${n.our_take}\nInspired by a competitor post (${n.format}): ${n.post_url}`, net, user.email,
  ]);
  revalidatePath("/ideas");
}
