import Link from "next/link";
import { requireClient } from "@/lib/access";
import { db } from "@/lib/db";
import { fmt } from "@/lib/fmt";
import { periodOf } from "@/lib/overview";
import PeriodTabs from "../period-tabs";

const PER_PAGE = 25;
const SORTS: Record<string, string> = { date: "published_at", views: "views", reach: "reach", likes: "likes", comments: "comments", shares: "shares", saves: "saves" };
const NAME: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", pinterest: "Pinterest" };

export default async function Posts({ searchParams }: { searchParams: Promise<{ days?: string; n?: string; sort?: string; page?: string }> }) {
  const { client } = await requireClient();
  const sp = await searchParams;
  const period = periodOf(sp.days ?? "30");
  const sort = SORTS[sp.sort ?? ""] ? (sp.sort as string) : "date";
  const page = Math.max(1, Number(sp.page) || 1);

  const nets = (await db.query("select distinct network from posts where client_id=$1 order by 1", [client.id])).rows.map((r) => r.network as string);
  const net = nets.includes(sp.n ?? "") ? (sp.n as string) : null;
  const asOf = (await db.query("select coalesce(max(published_at)::date, current_date)::text d from posts where client_id=$1", [client.id])).rows[0].d as string;

  // Both the list and the count are limited to this client, this network (if chosen) and period.
  const where = "client_id=$1 and published_at >= ($2::date - $3::int + 1) and published_at < ($2::date + 1) and ($4::text is null or network=$4)";
  const args = [client.id, asOf, period, net];
  const [{ rows }, { rows: total }] = await Promise.all([
    db.query(
      `select network, kind, to_char(published_at,'Mon DD, YYYY') as label, caption, url, views, reach, likes, comments, shares, saves
         from posts where ${where} order by ${SORTS[sort]} desc nulls last limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`,
      args,
    ),
    db.query(`select count(*)::int n from posts where ${where}`, args),
  ]);
  const pages = Math.max(1, Math.ceil(total[0].n / PER_PAGE));
  const href = (o: { n?: string | null; sort?: string; page?: number }) => {
    const p = new URLSearchParams({ days: String(period) });
    const n = o.n === undefined ? net : o.n;
    if (n) p.set("n", n);
    p.set("sort", o.sort ?? sort);
    if (o.page && o.page > 1) p.set("page", String(o.page));
    return `/posts?${p}`;
  };
  const cols: [string, string][] = [["views", "Views"], ["reach", "Reach"], ["likes", "Likes"], ["comments", "Comments"], ["shares", "Shares"], ["saves", "Saves"]];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-3xl font-semibold tracking-tight">Posts</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">{client.name}: {total[0].n} {total[0].n === 1 ? "post" : "posts"} in the last {period} days{net ? ` on ${NAME[net] ?? net}` : ""}.</p>
        </div>
        <PeriodTabs base="/posts" days={period} extra={`${net ? `&n=${net}` : ""}&sort=${sort}`} />
      </div>

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Network">
        {[null, ...nets].map((n) => (
          <Link
            key={n ?? "all"}
            href={href({ n, page: 1 })}
            aria-current={n === net ? "true" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${n === net ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"}`}
          >
            {n ? (NAME[n] ?? n) : "All networks"}
          </Link>
        ))}
      </div>

      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-[var(--muted)]">No posts in this period. Try a longer one, or import posts on the Data page.</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[46rem] text-sm">
              <caption className="sr-only">Posts, sorted by {sort}</caption>
              <thead className="border-b border-[var(--line)] text-left text-xs text-[var(--muted)]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold" aria-sort={sort === "date" ? "descending" : undefined}>
                    <Link href={href({ sort: "date", page: 1 })} className="underline-offset-2 hover:underline">Post</Link>
                  </th>
                  {cols.map(([k, l]) => (
                    <th key={k} scope="col" className="px-3 py-3 text-right font-semibold" aria-sort={sort === k ? "descending" : undefined}>
                      <Link href={href({ sort: k, page: 1 })} className="underline-offset-2 hover:underline">{l}{sort === k ? " ↓" : ""}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <tr key={i} className="border-t border-[var(--line)] align-top">
                    <td className="max-w-md px-4 py-3">
                      <div className="text-xs text-[var(--muted)]">{p.label} · {NAME[p.network] ?? p.network}{p.kind ? ` · ${p.kind}` : ""}</div>
                      <a href={p.url} target="_blank" rel="noreferrer" className="line-clamp-2 font-semibold hover:underline">{p.caption || "(no caption)"}</a>
                    </td>
                    {cols.map(([k]) => (
                      <td key={k} className="px-3 py-3 text-right tabular-nums">{fmt(p[k])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-end gap-3 border-t border-[var(--line)] p-3 text-xs font-bold">
            <span className="text-[var(--muted)]">Page {page} of {pages}</span>
            {page > 1 && <Link href={href({ page: page - 1 })} className="rounded-full border border-[var(--line)] px-3 py-2">Previous</Link>}
            {page < pages && <Link href={href({ page: page + 1 })} className="rounded-full border border-[var(--line)] px-3 py-2">Next</Link>}
          </nav>
        )}
      </div>
    </>
  );
}
