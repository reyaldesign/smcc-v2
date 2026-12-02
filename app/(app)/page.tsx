import Link from "next/link";
import { currentClient, requireUser } from "@/lib/access";
import { fmt } from "@/lib/fmt";
import { NET_COLOR } from "@/lib/networks";
import { getOverview, periodOf } from "@/lib/overview";
import Chart from "./chart";
import { Gauge, WeekdayBars } from "./charts";
import Greeting from "./greeting";
import { NetIcon } from "./net-icons";
import Panels from "./panels";
import PeriodTabs from "./period-tabs";

const NAME: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", pinterest: "Pinterest", googlebusiness: "Google Business", other: "Other" };
const nice = (n: string) => NAME[n] ?? n;
const long = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
const sign = (n: number) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${fmt(Math.abs(n))}`;
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

export default async function Overview({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const user = await requireUser();
  const { client } = await currentClient(user);
  const { days: d } = await searchParams;

  if (!client) {
    return (
      <div className="card mx-auto mt-10 max-w-md p-8 text-center">
        <h1 className="display text-xl font-semibold">No client yet</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {user.role === "admin" ? "Add your first client to start." : "You have not been given access to a client. Ask an admin."}
        </p>
        {user.role === "admin" && (
          <Link href="/admin/clients" className="btn mt-4 inline-block">
            Add a client
          </Link>
        )}
      </div>
    );
  }

  const period = periodOf(d);
  const o = await getOverview(client.id, period);
  const first = user.name.split(" ")[0];
  const nets = Object.keys(o.views.byNet);
  const followerNets = Object.keys(o.followers.now).sort((a, b) => o.followers.now[b] - o.followers.now[a]);

  // The sentence in the banner: only claims the numbers support.
  const byEng = Object.entries(o.engagement.byNet).sort((a, b) => b[1] - a[1]);
  const others = byEng.slice(1).map(([, v]) => v);
  const lead =
    byEng.length >= 2 && others.length && byEng[0][1] / (others.reduce((a, b) => a + b, 0) / others.length) >= 1.3
      ? `Lead with ${nice(byEng[0][0])}, where engagement is ${(byEng[0][1] / (others.reduce((a, b) => a + b, 0) / others.length)).toFixed(1)}x higher.`
      : null;
  const dp = o.posts.cur - o.posts.prev;
  const postLine =
    dp === 0 ? `Posting held at ${o.posts.cur} post${o.posts.cur === 1 ? "" : "s"}.` : `Posting ${dp > 0 ? "picked up to" : "slowed to"} ${o.posts.cur} post${o.posts.cur === 1 ? "" : "s"} (${dp > 0 ? "+" : ""}${dp}).`;

  const tiles = [
    {
      bg: "var(--tile-1)",
      label: `Views, last ${period} days`,
      value: fmt(o.views.cur),
      note: `vs ${fmt(o.views.prev)} the ${period} days before`,
    },
    {
      bg: "var(--tile-2)",
      label: "Avg engagement",
      value: o.engagement.rate === null ? "-" : pct(o.engagement.rate),
      note: o.engagement.rate === null ? "Not enough data yet" : "Likes, comments, shares and saves as a share of reach",
    },
    {
      bg: "var(--tile-3)",
      label: `Net followers, ${period} days`,
      value: sign(o.followers.totalChange),
      note: followerNets.length
        ? `${followerNets.map((n) => `${nice(n)} ${sign(o.followers.change[n])}`).join(" · ")} · ${fmt(o.followers.total)} total`
        : "No follower data yet",
    },
    {
      bg: "var(--tile-4)",
      label: `Posts, last ${period} days`,
      value: String(o.posts.cur),
      note: Object.keys(o.posts.byNet).length ? Object.entries(o.posts.byNet).map(([n, c]) => `${c} ${nice(n)}`).join(" · ") : "No posts in this period",
    },
  ];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Greeting name={first} />
          <p className="mt-1 text-sm text-[var(--muted)]">
            Here is how {client.name} performed in the last {period} days{o.hasData ? `, with data as of ${long(o.asOf)}` : ""}.
          </p>
        </div>
        <PeriodTabs base="/" days={period} />
      </div>

      {!o.hasData ? (
        <div className="card p-8 text-center">
          <h2 className="display text-lg font-semibold">No data for {client.name} yet</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">Import a Metricool export on the Data page and this fills in.</p>
          <Link href="/data" className="btn mt-4 inline-block">Go to Data</Link>
        </div>
      ) : (
        <>
          <section aria-label="Summary" className="mb-5 flex items-center gap-4 rounded-3xl bg-[var(--brand)] px-5 py-4 text-white">
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 20V10M12 20V4M18 20v-7" /></svg>
            </span>
            <div className="min-w-0">
              <h2 className="display text-lg font-semibold">You had {fmt(o.views.cur)} views.</h2>
              <p className="text-sm text-white/80">{[postLine, lead].filter(Boolean).join(" ")}</p>
            </div>
          </section>

          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className="tile" style={{ background: t.bg }}>
                <div className="tile-label">{t.label}</div>
                <div className="tile-value">{t.value}</div>
                <div className="tile-note">{t.note}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
            <div className="space-y-5">
              <section className="card p-5 md:p-6">
                <h2 className="display text-lg font-semibold">Views by day</h2>
                <div className="mt-3 flex flex-wrap gap-6">
                  <div className="min-w-32">
                    <div className="display text-4xl font-semibold">{fmt(o.views.cur)}</div>
                    <div className="mt-1 text-xs text-[var(--muted)]">last {period} days vs {fmt(o.views.prev)} before</div>
                    <ul className="mt-4 space-y-1.5 text-sm">
                      {nets.map((n) => (
                        <li key={n} className="flex items-center gap-2">
                          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: NET_COLOR[n] ?? "#888" }} />
                          {nice(n)}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="min-w-0 flex-1 basis-80">
                    <Chart
                      label="Views by day"
                      days={o.days}
                      layers={nets.map((n) => ({ name: nice(n), values: o.views.byNet[n], kind: "line" as const, color: NET_COLOR[n] ?? "#888" }))}
                    />
                  </div>
                </div>
              </section>

              <section className="card p-5 md:p-6">
                <div className="flex items-center justify-between">
                  <h2 className="display text-lg font-semibold">Audience by platform</h2>
                  {followerNets[0] && <span className="rounded-full bg-[var(--tile-2)] px-3 py-1 text-xs font-bold">Top platform: {nice(followerNets[0])}</span>}
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  {followerNets.map((n) => (
                    <div key={n} className="border-b-4 pb-3" style={{ borderColor: NET_COLOR[n] ?? "#888" }}>
                      <div className="display text-2xl font-semibold tabular-nums">{o.followers.now[n].toLocaleString()}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
                        <NetIcon network={n} className="h-4 w-4" /> {nice(n)} followers
                      </div>
                    </div>
                  ))}
                  {followerNets.length === 0 && <p className="text-sm text-[var(--muted)]">No follower data yet.</p>}
                </div>
              </section>
            </div>

            <div className="space-y-5">
              <section className="card p-5 md:p-6">
                <div className="flex items-baseline justify-between">
                  <h2 className="display text-lg font-semibold">Best day to post</h2>
                  <span className="text-xs text-[var(--muted)]">Avg views, 90 days</span>
                </div>
                <div className="mt-4">
                  <WeekdayBars avg={o.bestDay.avg} top={o.bestDay.top} />
                </div>
              </section>

              <section className="card p-5 md:p-6">
                <div className="flex items-baseline justify-between">
                  <h2 className="display text-lg font-semibold">Posting consistency</h2>
                  <span className="text-xs text-[var(--muted)]">Last 4 weeks</span>
                </div>
                <div className="relative mt-2">
                  <Gauge value={o.consistency.daysWithPost / o.consistency.of} label={`Posted on ${o.consistency.daysWithPost} of the last ${o.consistency.of} days`} />
                  <div className="absolute inset-x-0 bottom-1 text-center">
                    <div className="display text-3xl font-semibold">{Math.round((o.consistency.daysWithPost / o.consistency.of) * 100)}%</div>
                    <div className="text-xs text-[var(--muted)]">{o.consistency.daysWithPost} of {o.consistency.of} days with a post</div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
      <Panels clientId={client.id} industry={client.industry} services={client.services} />
    </>
  );
}
