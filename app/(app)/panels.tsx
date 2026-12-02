import Link from "next/link";
import { db } from "@/lib/db";

const when = (d: string | null) =>
  d ? new Date(d + (d.length === 10 ? "T00:00:00Z" : "")).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="display text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
const Later = ({ phase, text }: { phase: number; text: string }) => (
  <p className="text-sm text-[var(--muted)]">
    {text} <span className="ml-1 rounded-full bg-[var(--tile-4)] px-2 py-0.5 text-xs font-semibold text-[var(--ink)]">Phase {phase}</span>
  </p>
);

// The rest of the client command center: guidelines, reports, and the planning panels that arrive in later phases.
export default async function Panels({ clientId, industry, services }: { clientId: number; industry: string; services: string }) {
  const [profile, rep] = await Promise.all([
    db.query("select voice, tone, audience, hashtags, source, updated_at::text as updated from brand_profiles where client_id=$1", [clientId]),
    db.query("select last_report_url, last_report_at::text, next_report_due::text from clients where id=$1", [clientId]),
  ]);
  const bp = profile.rows[0];
  const r = rep.rows[0];

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-3">
      <Panel title="Brand guidelines" action={<Link href="/brand" className="text-xs font-bold text-[var(--accent)]">{bp ? "Open" : "Set up"}</Link>}>
        {!bp ? (
          <p className="text-sm text-[var(--muted)]">No brand profile yet. Everything the app writes for this client reads it first.</p>
        ) : (
          <dl className="space-y-2 text-sm">
            {[["Voice", bp.voice], ["Tone", bp.tone], ["Audience", bp.audience]].map(([k, v]) =>
              v ? (
                <div key={k}>
                  <dt className="text-xs font-semibold text-[var(--muted)]">{k}</dt>
                  <dd className="line-clamp-2">{v}</dd>
                </div>
              ) : null,
            )}
            {bp.hashtags.length > 0 && (
              <div>
                <dt className="text-xs font-semibold text-[var(--muted)]">Hashtags</dt>
                <dd>{bp.hashtags.map((t: string) => `#${t}`).join(" ")}</dd>
              </div>
            )}
            <p className="text-xs text-[var(--muted)]">Updated {when(bp.updated.slice(0, 10))} · source: {bp.source}</p>
          </dl>
        )}
      </Panel>

      <Panel title="Reports">
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-xs font-semibold text-[var(--muted)]">Last report</dt>
            <dd>
              {r.last_report_url ? (
                <a href={r.last_report_url} target="_blank" rel="noreferrer" className="font-bold text-[var(--accent)] underline">
                  Open the report{r.last_report_at ? ` from ${when(r.last_report_at)}` : ""}
                </a>
              ) : (
                <span className="text-[var(--muted)]">No report linked yet. An admin adds the link on the Clients page.</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-[var(--muted)]">Upcoming report</dt>
            <dd>{r.next_report_due ? <b>{when(r.next_report_due)}</b> : <span className="text-[var(--muted)]">No date set.</span>}</dd>
          </div>
        </dl>
      </Panel>

      <Panel title="About this client">
        <p className="text-sm">{industry || <span className="text-[var(--muted)]">No industry set.</span>}</p>
        <p className="mt-1 text-sm text-[var(--muted)]">{services || "What they sell is not set. An admin adds it on the Clients page; research uses it."}</p>
      </Panel>

      <Panel title="This month's recommendations">
        <Later phase={3} text="What to do more of, less of and test, built from this client's own results." />
      </Panel>
      <Panel title="Ideas">
        <Later phase={2} text="The idea queue with inspiration links, to approve, edit or reject." />
      </Panel>
      <Panel title="Calendar">
        <Later phase={2} text="The month's planned content, with the holidays that fit this brand." />
      </Panel>
    </div>
  );
}
