import { requireClient } from "@/lib/access";
import { db } from "@/lib/db";
import { STATUSES } from "@/lib/ideas";
import { deleteIdea, moveIdea } from "./actions";
import { AddForm, GenerateForm } from "./forms";

type Idea = { id: number; title: string; notes: string; network: string | null; status: string; source: string; flags: string[] };

export default async function Ideas() {
  const { user, client } = await requireClient();
  const canEdit = user.role !== "viewer";
  const { rows } = await db.query<Idea>(
    "select id, title, notes, network, status, source, flags from ideas where client_id=$1 and status <> 'rejected' order by id desc",
    [client.id],
  );

  return (
    <>
      <h1 className="display text-3xl font-semibold tracking-tight">Ideas: {client.name}</h1>
      <p className="mb-5 mt-1 text-sm text-[var(--muted)]">
        Post ideas for this client. Move an idea along as it is approved, produced and finished. Ideas are checked against the brand profile.
      </p>

      {canEdit && (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          <section className="card p-5">
            <h2 className="display text-base font-semibold">Generate with AI</h2>
            <p className="mb-3 mt-1 text-xs text-[var(--muted)]">Uses the brand profile, the best recent posts and the ideas already here, so it does not repeat them.</p>
            <GenerateForm />
          </section>
          <section className="card p-5">
            <h2 className="mb-3 display text-base font-semibold">Add your own</h2>
            <AddForm />
          </section>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {STATUSES.map((col) => {
          const items = rows.filter((r) => r.status === col.id);
          return (
            <section key={col.id} aria-labelledby={`col-${col.id}`} className="rounded-2xl bg-[var(--tile-2)]/60 p-3">
              <h2 id={`col-${col.id}`} className="mb-3 flex items-center justify-between px-1 text-sm font-bold">
                {col.label}
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[var(--muted)]">{items.length}</span>
              </h2>
              <ul className="space-y-3">
                {items.map((i) => (
                  <li key={i.id} className="card p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {i.network && <span className="rounded-full bg-[var(--tile-1)] px-2 py-0.5 text-xs font-semibold capitalize">{i.network}</span>}
                      {i.source === "ai" && <span className="rounded-full bg-[var(--tile-4)] px-2 py-0.5 text-xs font-semibold">AI</span>}
                      {i.source === "research" && <span className="rounded-full bg-[var(--tile-4)] px-2 py-0.5 text-xs font-semibold">Research</span>}
                    </div>
                    <h3 className="mt-2 text-[15px] font-bold leading-snug [overflow-wrap:anywhere]">{i.title}</h3>
                    {i.notes &&
                      (i.notes.length > 140 ? (
                        <details className="group mt-1.5">
                          <summary className="cursor-pointer list-none">
                            <p className="line-clamp-3 whitespace-pre-line text-sm text-[var(--muted)] [overflow-wrap:anywhere] group-open:line-clamp-none">{i.notes}</p>
                            <span className="mt-1 inline-block text-sm font-semibold text-[var(--accent)] group-open:hidden">Read more</span>
                            <span className="mt-1 hidden text-sm font-semibold text-[var(--accent)] group-open:inline-block">Show less</span>
                          </summary>
                        </details>
                      ) : (
                        <p className="mt-1.5 whitespace-pre-line text-sm text-[var(--muted)] [overflow-wrap:anywhere]">{i.notes}</p>
                      ))}
                    {i.flags.length > 0 && (
                      <ul className="mt-2 space-y-0.5 text-xs font-semibold text-red-800">
                        {i.flags.map((f) => (
                          <li key={f}>Brand check: {f}</li>
                        ))}
                      </ul>
                    )}
                    {canEdit && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
                        <form action={moveIdea} className="flex items-center gap-1.5">
                          <input type="hidden" name="id" value={i.id} />
                          <label className="sr-only" htmlFor={`mv-${i.id}`}>Move {i.title} to</label>
                          <select id={`mv-${i.id}`} name="status" defaultValue={i.status} className="field !w-auto !py-1 text-xs">
                            {STATUSES.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                            <option value="rejected">Reject</option>
                          </select>
                          <button className="btn-quiet !px-3 !py-1 !text-xs">Move</button>
                        </form>
                        <form action={deleteIdea} className="ml-auto">
                          <input type="hidden" name="id" value={i.id} />
                          <button className="text-xs font-semibold text-red-700 underline" aria-label={`Delete "${i.title}"`}>Delete</button>
                        </form>
                      </div>
                    )}
                  </li>
                ))}
                {items.length === 0 && <li className="px-1 text-xs text-[var(--muted)]">Nothing here yet.</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
