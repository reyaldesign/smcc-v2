"use server";

import { revalidatePath } from "next/cache";
import { requireWriter } from "@/lib/access";
import { db } from "@/lib/db";
import { key, num, parseCsv, when } from "@/lib/csv";

export type SaveState = { ok?: boolean; error?: string; note?: string };

const NETWORKS = ["facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest", "googlebusiness", "other"];
const MAX_ROWS = 20000;

// Header names a Metricool export (or our own template) might use, mapped to our field.
const POST_COLS: Record<string, string[]> = {
  network: ["network", "platform"],
  url: ["url", "link", "postlink", "permalink"],
  published_at: ["publishedat", "date", "posteddate", "publicationdate", "publishdate", "created", "createdtime"],
  kind: ["kind", "type", "format", "posttype", "mediatype"],
  caption: ["caption", "text", "message", "content", "description", "title"],
  views: ["views", "impressions", "videoviews", "plays"],
  reach: ["reach", "accountsreached"],
  likes: ["likes", "reactions", "likecount"],
  comments: ["comments", "commentcount"],
  shares: ["shares", "sharecount", "reposts"],
  saves: ["saves", "saved", "bookmarks"],
};
const DAILY_COLS: Record<string, string[]> = {
  network: ["network", "platform"],
  day: ["day", "date"],
  followers: ["followers", "follower", "totalfollowers"],
  views: ["views", "impressions"],
  visits: ["visits", "profilevisits", "pageviews"],
  posts: ["posts", "postspublished"],
  gained: ["gained", "newfollowers", "followersgained"],
  lost: ["lost", "unfollowers", "followerslost"],
};

function columns(header: string[], spec: Record<string, string[]>) {
  const idx: Record<string, number> = {};
  const keys = header.map(key);
  for (const [field, names] of Object.entries(spec)) {
    const i = keys.findIndex((k) => names.includes(k));
    if (i >= 0) idx[field] = i;
  }
  return idx;
}

async function readFile(fd: FormData) {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("Choose a .csv file");
  if (!file.name.toLowerCase().endsWith(".csv") || file.size > 10_000_000) throw new Error("Use a .csv file under 10 MB");
  const rows = parseCsv(await file.text());
  if (rows.length < 2) throw new Error("The file has no data rows");
  if (rows.length > MAX_ROWS + 1) throw new Error(`Too many rows (limit ${MAX_ROWS}). Split the file`);
  return { name: file.name.slice(0, 200), header: rows[0], body: rows.slice(1) };
}

const pickNetwork = (fd: FormData, cell?: string) => {
  const n = key(cell || String(fd.get("network") ?? ""));
  return NETWORKS.includes(n) ? n : null;
};

export async function importPosts(_prev: SaveState, fd: FormData): Promise<SaveState> {
  const { user, client } = await requireWriter();
  try {
    const { name, header, body } = await readFile(fd);
    const c = columns(header, POST_COLS);
    if (c.published_at === undefined || c.url === undefined) return { error: "Needs a date column and a link column" };
    const a: Record<string, (string | number | null)[]> = { network: [], url: [], kind: [], at: [], caption: [], views: [], reach: [], likes: [], comments: [], shares: [], saves: [] };
    let skipped = 0;
    for (const r of body) {
      const at = when(r[c.published_at]);
      const url = (r[c.url] ?? "").trim();
      const network = pickNetwork(fd, c.network === undefined ? undefined : r[c.network]);
      if (!at || !url || !network) { skipped++; continue; }
      a.network.push(network); a.url.push(url.slice(0, 500)); a.at.push(at);
      a.kind.push(c.kind === undefined ? null : r[c.kind]?.trim().toLowerCase() || null);
      a.caption.push(c.caption === undefined ? "" : (r[c.caption] ?? "").slice(0, 3000));
      for (const k of ["views", "reach", "likes", "comments", "shares", "saves"]) {
        const v = c[k] === undefined ? null : num(r[c[k]]);
        a[k].push(v === null ? null : Math.round(v));
      }
    }
    if (!a.url.length) return { error: "No usable rows. Check the date, link and network columns" };
    await db.query(
      `insert into posts (client_id, network, url, kind, published_at, caption, views, reach, likes, comments, shares, saves)
       select $1, * from unnest($2::text[], $3::text[], $4::text[], $5::timestamp[], $6::text[], $7::int[], $8::int[], $9::int[], $10::int[], $11::int[], $12::int[])
        as t(network, url, kind, published_at, caption, views, reach, likes, comments, shares, saves)
       on conflict (client_id, network, url) do update set kind=excluded.kind, published_at=excluded.published_at, caption=excluded.caption,
         views=excluded.views, reach=excluded.reach, likes=excluded.likes, comments=excluded.comments, shares=excluded.shares, saves=excluded.saves`,
      [client.id, a.network, a.url, a.kind, a.at, a.caption, a.views, a.reach, a.likes, a.comments, a.shares, a.saves],
    );
    await db.query("insert into imports (client_id, kind, filename, rows, created_by) values ($1,'posts_csv',$2,$3,$4)", [client.id, name, a.url.length, user.email]);
    revalidatePath("/", "layout");
    return { ok: true, note: `Loaded ${a.url.length} posts${skipped ? `, skipped ${skipped} rows without a date, link or network` : ""}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not import" };
  }
}

export async function importDaily(_prev: SaveState, fd: FormData): Promise<SaveState> {
  const { user, client } = await requireWriter();
  try {
    const { name, header, body } = await readFile(fd);
    const c = columns(header, DAILY_COLS);
    const metrics = ["followers", "views", "visits", "posts", "gained", "lost"].filter((m) => c[m] !== undefined);
    if (c.day === undefined || metrics.length === 0) return { error: "Needs a date column and at least one of: followers, views, visits, posts, gained, lost" };
    const net: string[] = [], met: string[] = [], day: string[] = [], val: number[] = [];
    let skipped = 0;
    for (const r of body) {
      const d = when(r[c.day])?.slice(0, 10);
      const network = pickNetwork(fd, c.network === undefined ? undefined : r[c.network]);
      if (!d || !network) { skipped++; continue; }
      for (const m of metrics) {
        const v = num(r[c[m]]);
        if (v !== null) { net.push(network); met.push(m); day.push(d); val.push(v); }
      }
    }
    if (!val.length) return { error: "No usable rows. Check the date and network columns" };
    await db.query(
      `insert into daily_metrics (client_id, network, metric, day, value)
       select $1, * from unnest($2::text[], $3::text[], $4::date[], $5::float8[]) as t(network, metric, day, value)
       on conflict (client_id, network, metric, day) do update set value = excluded.value`,
      [client.id, net, met, day, val],
    );
    await db.query("insert into imports (client_id, kind, filename, rows, created_by) values ($1,'daily_csv',$2,$3,$4)", [client.id, name, val.length, user.email]);
    revalidatePath("/", "layout");
    return { ok: true, note: `Loaded ${val.length} values${skipped ? `, skipped ${skipped} rows` : ""}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not import" };
  }
}
