import Link from "next/link";
import { requireClient } from "@/lib/access";
import { db } from "@/lib/db";
import { fmt } from "@/lib/fmt";
import { NET_COLOR } from "@/lib/networks";
import { getOverview, periodOf } from "@/lib/overview";
import Chart from "../chart";
import { NetIcon } from "../net-icons";
import PeriodTabs from "../period-tabs";

const NAME: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", pinterest: "Pinterest", googlebusiness: "Google Business", other: "Other" };
const sign = (n: number) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${fmt(Math.abs(n))}`;

export default async function Platforms({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { client } = await requireClient();
  const period = periodOf((await searchParams).days);
  const [o, accts] = await Promise.all([
    getOverview(client.id, period),
    db.query("select network, handle from social_accounts where client_id=$1 order by network", [client.id]),
  ]);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-3xl font-semibold tracking-tight">Platforms</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">{client.name}, one card per connected network, last {period} days.</p>
        </div>
        <PeriodTabs base="/platforms" days={period} />
      </div>

      {accts.rows.length === 0 && (
        <div className="card p-8 text-center text-sm text-[var(--muted)]">
          No accounts connected. An admin adds them on the <Link href="/admin/clients" className="font-bold text-[var(--accent)] underline">Clients</Link> page.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {accts.rows.map((a) => {
          const n: string = a.network;
          const views = o.views.byNet[n];
          const rate = o.engagement.byNet[n];
          const stat = (label: string, value: string, note?: string) => (
            <div>
              <div className="text-xs font-semibold text-[var(--muted)]">{label}</div>
              <div className="display text-2xl font-semibold tabular-nums">{value}</div>
              {note && <div className="text-xs text-[var(--muted)]">{note}</div>}
            </div>
          );
          return (
            <section key={n} className="card p-5 md:p-6">
              <div className="mb-4 flex items-center gap-3">
                <NetIcon network={n} className="h-7 w-7" />
                <div>
                  <h2 className="display text-lg font-semibold">{NAME[n] ?? n}</h2>
                  <p className="text-xs text-[var(--muted)]">{a.handle ? `@${a.handle}` : "No handle saved"}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {stat("Followers", n in o.followers.now ? o.followers.now[n].toLocaleString() : "-", n in o.followers.change ? `${sign(o.followers.change[n])} in ${period} days` : undefined)}
                {stat("Views", views ? fmt(views.reduce<number>((t, v) => t + (v ?? 0), 0)) : "-")}
                {stat("Posts", String(o.posts.byNet[n] ?? 0))}
                {stat("Engagement", rate === undefined ? "-" : `${(rate * 100).toFixed(1)}%`)}
              </div>
              {views && (
                <div className="mt-4">
                  <Chart label={`${NAME[n] ?? n} views by day`} days={o.days} layers={[{ name: "Views", values: views, kind: "line", color: NET_COLOR[n] ?? "#888" }]} />
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
