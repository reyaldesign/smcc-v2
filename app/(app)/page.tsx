import Link from "next/link";
import { currentClient, requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { fmt } from "@/lib/fmt";
import { NET_TEXT } from "@/lib/networks";
import { NetIcon } from "./net-icons";

const NAME: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", pinterest: "Pinterest" };
const when = (d: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
const Later = ({ phase, text }: { phase: number; text: string }) => (
  <p className="text-sm text-zinc-600">
    {text} <span className="ml-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600">Phase {phase}</span>
  </p>
);

export default async function CommandCenter() {
  const user = await requireUser();
  const { client } = await currentClient(user);

  if (!client) {
    return (
      <div className="card mx-auto mt-10 max-w-md p-8 text-center">
        <h1 className="text-lg font-bold">No client yet</h1>
        <p className="mt-2 text-sm text-zinc-600">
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

  // Every query below is limited to this one client.
  const id = client.id;
  const [accts, followers, lastPost, profile, rep] = await Promise.all([
    db.query("select network, handle from social_accounts where client_id=$1 order by network", [id]),
    db.query("select network, day::text, value from daily_metrics where client_id=$1 and metric='followers' and day >= current_date - 40 order by day", [id]),
    db.query("select network, to_char(max(published_at),'YYYY-MM-DD') as last, count(*) filter (where published_at >= now() - interval '30 days')::int as recent from posts where client_id=$1 group by network", [id]),
    db.query("select *, updated_at::text as updated_text from brand_profiles where client_id=$1", [id]),
    db.query("select last_report_url, last_report_at::text, next_report_due::text from clients where id=$1", [id]),
  ]);

  const health = accts.rows.map((a) => {
    const series = followers.rows.filter((r) => r.network === a.network);
    const now = series.at(-1);
    const past = series.find((r) => r.day >= new Date(Date.now() - 31 * 864e5).toISOString().slice(0, 10)) ?? series[0];
    const p = lastPost.rows.find((r) => r.network === a.network);
    return { ...a, followers: now?.value ?? null, change: now && past ? now.value - past.value : null, last: p?.last ?? null, recent: p?.recent ?? 0 };
  });
  const bp = profile.rows[0];
  const r = rep.rows[0];

  return (
    <>
      <div className="mb-5">
        <h1 className="text-xl font-bold tracking-tight">{client.name}</h1>
        <p className="text-sm text-zinc-600">{[client.industry, client.services].filter(Boolean).join(" · ") || "Add the industry and what this client sells on the Clients page."}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Connected accounts">
          {health.length === 0 ? (
            <p className="text-sm text-zinc-600">No accounts connected yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {health.map((h) => (
                <li key={h.network} className="flex items-center gap-3 py-2.5">
                  <NetIcon network={h.network} className="h-6 w-6 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold" style={{ color: NET_TEXT[h.network] }}>
                      {NAME[h.network] ?? h.network} <span className="font-normal text-zinc-600">{h.handle ? `@${h.handle}` : ""}</span>
                    </div>
                    <div className="text-xs text-zinc-600">
                      {h.last ? `Last post ${when(h.last)} · ${h.recent} in 30 days` : "No posts stored"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold tabular-nums">{fmt(h.followers)}</div>
                    <div className="text-xs tabular-nums text-zinc-600">
                      {h.change === null ? "no trend" : `${h.change > 0 ? "+" : ""}${fmt(h.change)} in 30 days`}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Brand guidelines" action={<Link href="/brand" className="text-xs font-bold text-[var(--accent)]">{bp ? "Open" : "Set up"}</Link>}>
          {!bp ? (
            <p className="text-sm text-zinc-600">No brand profile yet. Everything the app writes for this client reads it first.</p>
          ) : (
            <dl className="space-y-2 text-sm">
              {[["Voice", bp.voice], ["Tone", bp.tone], ["Audience", bp.audience]].map(([k, v]) =>
                v ? (
                  <div key={k}>
                    <dt className="text-xs font-semibold text-zinc-600">{k}</dt>
                    <dd className="line-clamp-2">{v}</dd>
                  </div>
                ) : null,
              )}
              {bp.hashtags.length > 0 && (
                <div>
                  <dt className="text-xs font-semibold text-zinc-600">Hashtags</dt>
                  <dd>{bp.hashtags.map((t: string) => `#${t}`).join(" ")}</dd>
                </div>
              )}
              <p className="text-xs text-zinc-600">Updated {when(bp.updated_text)} · source: {bp.source}</p>
            </dl>
          )}
        </Panel>

        <Panel title="Last report">
          {r.last_report_url ? (
            <a href={r.last_report_url} target="_blank" rel="noreferrer" className="text-sm font-bold text-[var(--accent)] underline">
              Open the report{r.last_report_at ? ` from ${when(r.last_report_at)}` : ""}
            </a>
          ) : (
            <p className="text-sm text-zinc-600">No report linked yet. An admin adds the link on the Clients page.</p>
          )}
        </Panel>

        <Panel title="Upcoming report">
          {r.next_report_due ? <p className="text-sm font-bold">{when(r.next_report_due)}</p> : <p className="text-sm text-zinc-600">No date set.</p>}
        </Panel>

        <Panel title="This month's recommendations">
          <Later phase={3} text="Plain-language guidance on what to do more of, less of and test, built from this client's own results." />
        </Panel>
        <Panel title="Ideas">
          <Later phase={2} text="The idea queue with inspiration links, to approve, edit or reject." />
        </Panel>
        <div className="lg:col-span-2">
          <Panel title="Calendar">
            <Later phase={2} text="The month's planned content, with the holidays that fit this brand." />
          </Panel>
        </div>
      </div>
    </>
  );
}
