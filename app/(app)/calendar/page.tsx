import Link from "next/link";
import { requireClient } from "@/lib/access";
import { db } from "@/lib/db";
import { holidays } from "@/lib/holidays";
import { deleteItem } from "./actions";
import { AddItemForm } from "./forms";

type Item = { id: number; day: string; title: string; network: string | null; notes: string };

const pad = (n: number) => String(n).padStart(2, "0");
const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { user, client } = await requireClient();
  const canEdit = user.role !== "viewer";

  const now = new Date();
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test((await searchParams).m ?? "") ? (await searchParams).m! : `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const [y, mo] = m.split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const daysIn = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const start = first.getUTCDay(); // empty cells before the 1st
  const prev = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
  const from = `${m}-01`;
  const to = `${next}-01`;

  const [{ rows: items }, { rows: published }, { rows: ideas }] = await Promise.all([
    db.query<Item>("select id, day::text, title, network, notes from calendar_items where client_id=$1 and day >= $2 and day < $3 order by day, id", [client.id, from, to]),
    db.query<{ day: string; n: number }>(
      "select published_at::date::text as day, count(*)::int as n from posts where client_id=$1 and published_at >= $2 and published_at < $3 group by 1",
      [client.id, from, to],
    ),
    db.query<{ id: number; title: string }>("select id, title from ideas where client_id=$1 and status in ('approved','production') order by id desc limit 100", [client.id]),
  ]);

  const hol = holidays(y);
  const pubBy = new Map(published.map((p) => [p.day, p.n]));
  const day = (d: number) => `${m}-${pad(d)}`;
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const monthName = first.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
  const busy = Array.from({ length: daysIn }, (_, i) => i + 1).filter((d) => hol[day(d)] || pubBy.get(day(d)) || items.some((i) => i.day === day(d)));

  const cell = (d: number) => {
    const k = day(d);
    return (
      <>
        {hol[k] && <div className="mt-1 rounded-md bg-[var(--tile-1)] px-1.5 py-0.5 text-[11px] font-semibold leading-tight">{hol[k]}</div>}
        {items.filter((i) => i.day === k).map((i) => (
          <div key={i.id} className="mt-1 rounded-md border border-[var(--line)] bg-white px-1.5 py-1 text-[11px] leading-tight">
            <span className="font-semibold">{i.title}</span>
            {i.network && <span className="ml-1 capitalize text-[var(--muted)]">{i.network}</span>}
            {canEdit && (
              <form action={deleteItem} className="inline">
                <input type="hidden" name="id" value={i.id} />
                <button className="ml-1.5 text-red-700 underline" aria-label={`Remove ${i.title} from ${k}`}>Remove</button>
              </form>
            )}
          </div>
        ))}
        {!!pubBy.get(k) && <div className="mt-1 text-[11px] text-[var(--muted)]">{pubBy.get(k)} published</div>}
      </>
    );
  };

  return (
    <>
      <h1 className="display text-3xl font-semibold tracking-tight">Calendar: {client.name}</h1>
      <p className="mb-5 mt-1 text-sm text-[var(--muted)]">
        Planned posts, US holidays and what was already published. Add a post to a day, or schedule an approved idea.
      </p>

      {canEdit && (
        <section className="card mb-6 p-5">
          <h2 className="mb-3 display text-base font-semibold">Plan a post</h2>
          <AddItemForm defaultDay={m === today.slice(0, 7) ? today : from} ideas={ideas} />
        </section>
      )}

      <div className="mb-3 flex items-center gap-3">
        <h2 className="display text-xl font-semibold">{monthName}</h2>
        <nav aria-label="Month" className="ml-auto flex gap-2 text-sm font-semibold">
          <Link href={`/calendar?m=${prev}`} className="btn-quiet !py-1">Previous</Link>
          <Link href="/calendar" className="btn-quiet !py-1">Today</Link>
          <Link href={`/calendar?m=${next}`} className="btn-quiet !py-1">Next</Link>
        </nav>
      </div>

      <div className="card hidden overflow-hidden md:block">
        <div className="grid grid-cols-7 border-b border-[var(--line)] bg-[var(--bg)] text-xs font-bold text-[var(--muted)]">
          {WEEK.map((w) => (
            <div key={w} className="px-2 py-1.5">{w}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: start }, (_, i) => (
            <div key={`e${i}`} className="min-h-24 border-b border-r border-[var(--line)] bg-[var(--bg)]/60" />
          ))}
          {Array.from({ length: daysIn }, (_, i) => i + 1).map((d) => (
            <div key={d} className={`min-h-24 border-b border-r border-[var(--line)] p-1.5 ${day(d) === today ? "bg-[var(--tile-1)]/30" : ""}`}>
              <div className={`text-xs font-bold ${day(d) === today ? "text-[var(--accent)]" : ""}`}>{d}</div>
              {cell(d)}
            </div>
          ))}
        </div>
      </div>

      <ul className="space-y-2 md:hidden" aria-label="Days with something planned">
        {busy.map((d) => (
          <li key={d} className="card p-3">
            <div className="text-sm font-bold">{new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}</div>
            {cell(d)}
          </li>
        ))}
        {busy.length === 0 && <li className="text-sm text-[var(--muted)]">Nothing planned this month.</li>}
      </ul>
    </>
  );
}
