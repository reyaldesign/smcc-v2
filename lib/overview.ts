import { db } from "@/lib/db";

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];
export const periodOf = (v: string | undefined): Period => (PERIODS.find((p) => String(p) === v) ?? 7) as Period;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(new Date(s + "T00:00:00Z").getTime() + n * 864e5));
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
const sum = (a: (number | null)[]) => a.reduce<number>((t, v) => t + (v ?? 0), 0);

export type Overview = {
  asOf: string;
  days: string[];
  hasData: boolean;
  views: { cur: number; prev: number; byNet: Record<string, (number | null)[]> };
  engagement: { rate: number | null; byNet: Record<string, number> };
  followers: { now: Record<string, number>; change: Record<string, number>; total: number; totalChange: number };
  posts: { cur: number; prev: number; byNet: Record<string, number> };
  bestDay: { avg: (number | null)[]; top: number | null }; // Monday first
  consistency: { daysWithPost: number; of: number };
};

// Everything the Overview shows, for one client. "As of" is the last day we hold data for, not today,
// because imports lag behind. The previous period is the same number of days just before this one.
export async function getOverview(clientId: number, period: Period): Promise<Overview> {
  const last = await db.query("select greatest((select max(day) from daily_metrics where client_id=$1), (select max(published_at)::date from posts where client_id=$1)) as d", [clientId]);
  const asOf: string = last.rows[0].d ? iso(new Date(last.rows[0].d.getTime() - last.rows[0].d.getTimezoneOffset() * 6e4)) : iso(new Date());
  const start = addDays(asOf, -(period - 1));
  const prevStart = addDays(start, -period);
  const days = range(start, period);

  const [daily, posts, wk] = await Promise.all([
    db.query("select network, metric, day::text, value from daily_metrics where client_id=$1 and day between $2::date and $3::date and metric in ('views','followers')", [clientId, addDays(prevStart, -1), asOf]),
    db.query(
      "select network, to_char(published_at,'YYYY-MM-DD') d, views, reach, likes, comments, shares, saves from posts where client_id=$1 and published_at >= $2::date and published_at < ($3::date + 1)",
      [clientId, prevStart, asOf],
    ),
    db.query(
      "select extract(isodow from published_at)::int dow, avg(views) v, count(*)::int n from posts where client_id=$1 and published_at >= $2::date and published_at < ($3::date + 1) and views is not null group by 1",
      [clientId, addDays(asOf, -89), asOf],
    ),
  ]);

  // Daily views per network, in this period and the one before.
  const viewsByNet: Record<string, (number | null)[]> = {};
  let prevViews = 0;
  for (const r of daily.rows.filter((r) => r.metric === "views")) {
    if (r.day >= start) (viewsByNet[r.network] ??= days.map(() => null))[days.indexOf(r.day)] = r.value;
    else if (r.day >= prevStart) prevViews += r.value;
  }
  for (const k of Object.keys(viewsByNet)) if (viewsByNet[k].every((v) => v === null)) delete viewsByNet[k];

  // Followers now, and how they changed over the period: last known value at the end versus the day before the start.
  const now: Record<string, number> = {}, change: Record<string, number> = {};
  const nets = [...new Set(daily.rows.filter((r) => r.metric === "followers").map((r) => r.network as string))];
  for (const n of nets) {
    const s = daily.rows.filter((r) => r.metric === "followers" && r.network === n).sort((a, b) => (a.day < b.day ? -1 : 1));
    const end = s.at(-1)!;
    const base = [...s].reverse().find((r) => r.day < start) ?? s.find((r) => r.day >= start)!;
    now[n] = end.value;
    change[n] = end.value - base.value;
  }

  // Posts and engagement (likes + comments + shares + saves, as a share of reach).
  const cur = posts.rows.filter((r) => r.d >= start);
  const prev = posts.rows.filter((r) => r.d < start);
  const byNetPosts: Record<string, number> = {};
  const eng: Record<string, { e: number; r: number }> = {};
  let e = 0, rch = 0;
  for (const p of cur) {
    byNetPosts[p.network] = (byNetPosts[p.network] ?? 0) + 1;
    if (p.reach > 0) {
      const x = (p.likes ?? 0) + (p.comments ?? 0) + (p.shares ?? 0) + (p.saves ?? 0);
      e += x; rch += p.reach;
      const a = (eng[p.network] ??= { e: 0, r: 0 });
      a.e += x; a.r += p.reach;
    }
  }
  const engByNet = Object.fromEntries(Object.entries(eng).map(([k, v]) => [k, v.e / v.r]));

  const avg: (number | null)[] = Array(7).fill(null);
  for (const r of wk.rows) avg[r.dow - 1] = Number(r.v);
  const known = avg.filter((v): v is number => v !== null);

  // Posting consistency: days with at least one post in the last 28.
  const from28 = addDays(asOf, -27);
  const posted = new Set((await db.query("select distinct to_char(published_at,'YYYY-MM-DD') d from posts where client_id=$1 and published_at >= $2::date and published_at < ($3::date + 1)", [clientId, from28, asOf])).rows.map((r) => r.d));

  return {
    asOf,
    days,
    hasData: daily.rows.length > 0 || posts.rows.length > 0,
    views: { cur: sum(Object.values(viewsByNet).flat()), prev: prevViews, byNet: viewsByNet },
    engagement: { rate: rch > 0 ? e / rch : null, byNet: engByNet },
    followers: { now, change, total: sum(Object.values(now)), totalChange: sum(Object.values(change)) },
    posts: { cur: cur.length, prev: prev.length, byNet: byNetPosts },
    bestDay: { avg, top: known.length ? avg.indexOf(Math.max(...known)) : null },
    consistency: { daysWithPost: posted.size, of: 28 },
  };
}
