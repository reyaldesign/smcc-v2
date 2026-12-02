import { requireAdmin } from "@/lib/access";
import { db } from "@/lib/db";
import { archiveClient, removeAccount } from "./actions";
import { AccountForm, ClientForm } from "./forms";

export default async function Clients() {
  await requireAdmin();
  const [{ rows: clients }, { rows: accts }] = await Promise.all([
    db.query(`select id, name, industry, services, clickup_url, last_report_url, last_report_at::text, next_report_due::text, archived from clients order by archived, name`),
    db.query("select id, client_id, network, handle, metricool_blog_id from social_accounts order by network"),
  ]);

  return (
    <>
      <h1 className="display text-3xl font-semibold tracking-tight">Clients</h1>
      <p className="mb-5 mt-1 text-sm text-[var(--muted)]">One record per client: their accounts, industry, what they sell and report dates. Brand guidelines are on the Brand page.</p>

      <details className="card mb-5 p-5">
        <summary className="cursor-pointer display text-base font-semibold">Add a client</summary>
        <div className="mt-4"><ClientForm /></div>
      </details>

      <div className="space-y-3">
        {clients.map((c) => (
          <details key={c.id} className={`card p-4 ${c.archived ? "opacity-60" : ""}`}>
            <summary className="flex cursor-pointer items-center gap-3 display text-base font-semibold">
              {c.name}
              <span className="font-normal text-[var(--muted)]">{accts.filter((a) => a.client_id === c.id).map((a) => a.network).join(", ") || "no accounts"}</span>
              {c.archived && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs">Archived</span>}
            </summary>
            <div className="mt-4 space-y-5">
              <ClientForm c={c} />
              <div>
                <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Social accounts</h2>
                <ul className="mb-3 space-y-1 text-sm">
                  {accts.filter((a) => a.client_id === c.id).map((a) => (
                    <li key={a.id} className="flex items-center gap-3">
                      <span className="w-24 font-semibold capitalize">{a.network}</span>
                      <span className="text-[var(--muted)]">{a.handle ? `@${a.handle}` : "no handle"} {a.metricool_blog_id ? `· Metricool ${a.metricool_blog_id}` : ""}</span>
                      <form action={removeAccount} className="ml-auto">
                        <input type="hidden" name="id" value={a.id} />
                        <button className="text-xs font-semibold text-red-700 underline">Remove</button>
                      </form>
                    </li>
                  ))}
                </ul>
                <AccountForm clientId={c.id} />
              </div>
              <form action={archiveClient}>
                <input type="hidden" name="id" value={c.id} />
                <button className="btn-quiet">{c.archived ? "Restore client" : "Archive client"}</button>
                <span className="ml-2 text-xs text-[var(--muted)]">Archiving hides the client from everyone. Nothing is deleted.</span>
              </form>
            </div>
          </details>
        ))}
        {clients.length === 0 && <p className="text-sm text-[var(--muted)]">No clients yet.</p>}
      </div>
    </>
  );
}
