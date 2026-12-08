import { requireClient } from "@/lib/access";
import { db } from "@/lib/db";
import { CsvForm } from "./forms";
import { syncAllClients, syncThisClient } from "./sync";

export default async function Data() {
  const { user, client } = await requireClient();
  const id = client.id;
  const [daily, posts, imports, runs] = await Promise.all([
    db.query("select network, min(day)::text as from, max(day)::text as to, count(*)::int as n from daily_metrics where client_id=$1 group by network order by network", [id]),
    db.query("select network, to_char(min(published_at),'YYYY-MM-DD') as from, to_char(max(published_at),'YYYY-MM-DD') as to, count(*)::int as n from posts where client_id=$1 group by network order by network", [id]),
    db.query("select kind, filename, rows, created_by, to_char(created_at,'YYYY-MM-DD HH24:MI') as at from imports where client_id=$1 order by id desc limit 10", [id]),
    db.query("select distinct on (network) network, ok, posts, message, to_char(ran_at at time zone 'America/New_York','YYYY-MM-DD HH24:MI') as at from sync_runs where client_id=$1 order by network, id desc", [id]),
  ]);
  const canEdit = user.role !== "viewer";

  const table = (title: string, rows: { network: string; from: string; to: string; n: number }[], unit: string) => (
    <section className="card p-5">
      <h2 className="mb-2 display text-base font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Nothing stored yet.</p>
      ) : (
        <table className="w-full text-sm">
          <caption className="sr-only">{title} by network</caption>
          <thead className="text-left text-xs text-[var(--muted)]">
            <tr><th scope="col" className="py-1 font-semibold">Network</th><th scope="col" className="font-semibold">From</th><th scope="col" className="font-semibold">To</th><th scope="col" className="text-right font-semibold">{unit}</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.network} className="border-t border-[var(--line)]">
                <th scope="row" className="py-1.5 text-left font-semibold capitalize">{r.network}</th>
                <td>{r.from}</td><td>{r.to}</td><td className="text-right tabular-nums">{r.n.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );

  return (
    <>
      <h1 className="display text-3xl font-semibold tracking-tight">Data: {client.name}</h1>
      <p className="mb-5 mt-1 text-sm text-[var(--muted)]">
        Performance data feeds the analysis and recommendations. Until Metricool is connected by API, import an export here. Importing the same rows again updates them instead of duplicating.
      </p>

      <section className="card mb-5 p-5">
        <h2 className="display text-base font-semibold">Automatic updates (Apify)</h2>
        <p className="mb-3 mt-1 text-sm text-[var(--muted)]">
          Every morning after 6 AM Eastern the app reads each client&apos;s public Instagram, Facebook and TikTok pages and updates posts, likes, comments, shares, views and follower counts. Reach and saves are not public, so those still come from Metricool exports.
        </p>
        {runs.rows.length > 0 && (
          <ul className="mb-3 space-y-1 text-sm">
            {runs.rows.map((r) => (
              <li key={r.network} className={r.ok ? "text-[var(--muted)]" : "text-red-800"}>
                <span className="font-semibold capitalize">{r.network}</span> · {r.at} · {r.ok ? `${r.posts} posts read` : `failed: ${r.message}`}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <div className="flex flex-wrap gap-3">
            <form action={syncThisClient}><button className="btn">Update {client.name} now</button></form>
            {user.role === "admin" && <form action={syncAllClients}><button className="btn-quiet">Update all clients now</button></form>}
          </div>
        )}
      </section>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        {table("Daily stats stored", daily.rows as never, "Values")}
        {table("Posts stored", posts.rows as never, "Posts")}
      </div>

      {canEdit && (
        <div className="space-y-4">
          <section className="card p-5">
            <h2 className="display text-base font-semibold">Import posts (CSV)</h2>
            <p className="mb-3 mt-1 text-xs text-[var(--muted)]">Needs a date column and a link column. Reads reach, views, likes, comments, shares, saves, format and caption when present.</p>
            <CsvForm kind="posts" />
          </section>
          <section className="card p-5">
            <h2 className="display text-base font-semibold">Import daily stats (CSV)</h2>
            <p className="mb-3 mt-1 text-xs text-[var(--muted)]">Needs a date column plus any of: followers, views, visits, posts, gained, lost.</p>
            <CsvForm kind="daily" />
          </section>
        </div>
      )}

      <section className="card mt-5 p-5">
        <h2 className="mb-2 display text-base font-semibold">Recent imports</h2>
        {imports.rows.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">None yet.</p>
        ) : (
          <ul className="space-y-1 text-sm text-[var(--muted)]">
            {imports.rows.map((i, k) => (
              <li key={k}>{i.at} · {i.kind.replace("_", " ")} · {i.filename} · {i.rows} rows · {i.created_by}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
