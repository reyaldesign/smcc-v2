import Link from "next/link";
import { requireClient } from "@/lib/access";
import { db } from "@/lib/db";
import { fmt } from "@/lib/fmt";
import { deleteNote, noteToIdea, removeCompetitor, studyPost } from "./actions";
import { AddCompetitorForm, RunButton } from "./forms";

type Comp = { id: number; network: string; handle: string; name: string; followers: number | null; fetched_at: string | null };
type Post = {
  id: number; network: string; kind: string; url: string; caption: string; views: number | null; likes: number | null;
  comments: number | null; shares: number | null; published_at: string | null; handle: string; eng: number | null; studied: boolean; has_image: boolean;
};
type Page = { id: number; url: string; caption: string; handle: string; studied: boolean };
type Note = {
  id: number; network: string | null; post_url: string | null; format: string; topic: string; hook: string; why_it_works: string;
  we_do_it: string; our_take: string; handle: string | null; image_id: number | null;
};

// Whitelist: the sort comes from the address bar and goes into the query.
const SORTS = {
  engagement: { label: "Engagement for their size", sql: "eng" },
  views: { label: "Views", sql: "p.views" },
  likes: { label: "Likes", sql: "p.likes" },
} as const;
type SortKey = keyof typeof SORTS;

const WE: Record<string, string> = { yes: "We do this", partly: "We partly do this", no: "We do not do this yet" };
const ago = (d: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "unknown date");

export default async function Research({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { user, client } = await requireClient();
  const canEdit = user.role !== "viewer";
  const q = await searchParams;
  const sort: SortKey = q.sort && q.sort in SORTS ? (q.sort as SortKey) : "engagement";

  const [{ rows: comps }, { rows: top }, { rows: notes }, { rows: pages }] = await Promise.all([
    db.query<Comp>("select id, network, handle, name, followers, fetched_at::text from competitors where client_id=$1 order by network, handle", [client.id]),
    db.query<Post>(
      `select p.id, p.network, p.kind, p.url, p.caption, p.views, p.likes, p.comments, p.shares, p.published_at::text, c.handle,
         case when c.followers > 0 then (coalesce(p.likes,0) + 3*coalesce(p.comments,0) + 5*coalesce(p.shares,0))::float / c.followers * 1000 end as eng,
         exists(select 1 from research_notes n where n.post_id = p.id) as studied, (p.image_data is not null) as has_image
       from competitor_posts p join competitors c on c.id = p.competitor_id
       where p.client_id=$1 and p.published_at > now() - interval '60 days'
       order by ${SORTS[sort].sql} desc nulls last, p.id limit 10`,
      [client.id],
    ),
    db.query<Note>(
      `select n.id, n.network, n.post_url, n.format, n.topic, n.hook, n.why_it_works, n.we_do_it, n.our_take, c.handle, (select cp.id from competitor_posts cp where cp.id = n.post_id and cp.image_data is not null) as image_id
       from research_notes n left join competitors c on c.id = n.competitor_id where n.client_id=$1 order by n.id desc limit 50`,
      [client.id],
    ),
    db.query<Page>(
      `select p.id, p.url, p.caption, c.handle, exists(select 1 from research_notes n where n.post_id = p.id) as studied
       from competitor_posts p join competitors c on c.id = p.competitor_id
       where p.client_id=$1 and p.kind = 'page' order by c.handle, length(p.url), p.url limit 60`,
      [client.id],
    ),
  ]);

  return (
    <>
      <h1 className="display text-3xl font-semibold tracking-tight">Research: {client.name}</h1>
      <p className="mb-5 mt-1 text-sm text-[var(--muted)]">
        Add competitors, run the research, study their top posts and save what you learn. The library feeds the Ideas board, so ideas fill gaps in what this client already does.
      </p>

      <section className="card mb-6 p-5">
        <h2 className="mb-3 display text-base font-semibold">Competitors</h2>
        {comps.length > 0 && (
          <ul className="mb-4 divide-y divide-[var(--line)] text-sm">
            {comps.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-semibold capitalize">{c.network}</span>
                <span>{c.network === "website" ? c.handle : `@${c.handle}`}</span>
                {c.name && <span className="text-[var(--muted)]">{c.name}</span>}
                <span className="text-xs text-[var(--muted)]">
                  {c.network === "website" ? "" : `${c.followers ? `${fmt(c.followers)} followers` : "followers unknown"} · `}
                  {c.fetched_at ? `researched ${c.fetched_at.slice(0, 10)}` : "not researched yet"}
                </span>
                {canEdit && (
                  <form action={removeCompetitor} className="ml-auto">
                    <input type="hidden" name="id" value={c.id} />
                    <button className="text-xs font-semibold text-red-700 underline" aria-label={`Remove ${c.network === "website" ? c.handle : `@${c.handle}`}`}>Remove</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <div className="space-y-4">
            <AddCompetitorForm />
            <RunButton />
            <p className="text-xs text-[var(--muted)]">Reads each competitor&apos;s public posts from the last 60 days, or up to 12 pages of a website, through Apify. It costs a few cents per competitor.</p>
          </div>
        )}
        {!canEdit && comps.length === 0 && <p className="text-sm text-[var(--muted)]">No competitors added yet.</p>}
      </section>

      <section className="mb-6" aria-labelledby="top-h">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 id="top-h" className="display text-xl font-semibold">Top 10 competitor posts, last 60 days</h2>
          <nav aria-label="Sort by" className="ml-auto flex gap-2 text-sm font-semibold">
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <Link
                key={k}
                href={`/research?sort=${k}`}
                aria-current={k === sort ? "page" : undefined}
                className={`rounded-full px-3 py-1 ${k === sort ? "bg-[var(--brand)] text-white" : "border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"}`}
              >
                {SORTS[k].label}
              </Link>
            ))}
          </nav>
        </div>
        {top.length === 0 ? (
          <div className="card p-6 text-sm text-[var(--muted)]">No competitor posts yet. Add a competitor and run the research.</div>
        ) : (
          <ol className="space-y-3">
            {top.map((p, i) => (
              <li key={p.id} className="card flex gap-4 p-4">
                {p.has_image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/research/image/${p.id}`} alt="" loading="lazy" className="h-28 w-28 shrink-0 sm:h-36 sm:w-36 rounded-lg border border-[var(--line)] object-cover" />
                )}
                <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-extrabold">#{i + 1}</span>
                  <span className="rounded-full bg-[var(--tile-1)] px-2 py-0.5 font-semibold capitalize">{p.network}</span>
                  <span className="rounded-full bg-[var(--tile-4)] px-2 py-0.5 font-semibold capitalize">{p.kind}</span>
                  <span className="font-semibold">@{p.handle}</span>
                  <span className="text-[var(--muted)]">{ago(p.published_at)}</span>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="ml-auto font-semibold text-[var(--accent)] underline">Open post</a>
                </div>
                <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm">{p.caption || "(no caption)"}</p>
                <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs">
                  {[["Views", p.views], ["Likes", p.likes], ["Comments", p.comments], ["Shares", p.shares]].map(([l, v]) => (
                    <div key={l as string}><dt className="inline text-[var(--muted)]">{l}: </dt><dd className="inline font-bold tabular-nums">{v === null ? "n/a" : fmt(v as number)}</dd></div>
                  ))}
                  <div><dt className="inline text-[var(--muted)]">Engagement per 1K followers: </dt><dd className="inline font-bold tabular-nums">{p.eng === null ? "n/a" : p.eng.toFixed(1)}</dd></div>
                </dl>
                {canEdit && (
                  <div className="mt-3">
                    {p.studied ? (
                      <span className="text-xs font-semibold text-green-800">In the research library</span>
                    ) : (
                      <form action={studyPost}>
                        <input type="hidden" name="id" value={p.id} />
                        <button className="btn-quiet !py-1 !text-xs">Study and save</button>
                      </form>
                    )}
                  </div>
                )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {pages.length > 0 && (
        <section className="mb-6" aria-labelledby="pages-h">
          <h2 id="pages-h" className="mb-3 display text-xl font-semibold">Competitor website pages</h2>
          <ul className="space-y-3">
            {pages.map((p) => {
              const [title, ...rest] = p.caption.split("\n");
              return (
                <li key={p.id} className="card p-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-[var(--tile-4)] px-2 py-0.5 font-semibold">Website</span>
                    <span className="font-semibold">{p.handle}</span>
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="ml-auto font-semibold text-[var(--accent)] underline">Open page</a>
                  </div>
                  <h3 className="mt-2 text-sm font-bold">{title}</h3>
                  <p className="mt-1 line-clamp-3 text-sm text-[var(--muted)]">{rest.join(" ")}</p>
                  {canEdit && (
                    <div className="mt-3">
                      {p.studied ? (
                        <span className="text-xs font-semibold text-green-800">In the research library</span>
                      ) : (
                        <form action={studyPost}>
                          <input type="hidden" name="id" value={p.id} />
                          <button className="btn-quiet !py-1 !text-xs">Study and save</button>
                        </form>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="lib-h">
        <h2 id="lib-h" className="mb-3 display text-xl font-semibold">Research library</h2>
        {notes.length === 0 ? (
          <div className="card p-6 text-sm text-[var(--muted)]">Nothing saved yet. Use Study and save on a top post.</div>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {notes.map((n) => (
              <li key={n.id} className="card flex gap-4 p-4 text-sm">
                {n.image_id && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/research/image/${n.image_id}`} alt="" loading="lazy" className="h-24 w-24 shrink-0 rounded-lg border border-[var(--line)] object-cover" />
                )}
                <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {n.network && <span className="rounded-full bg-[var(--tile-1)] px-2 py-0.5 font-semibold capitalize">{n.network}</span>}
                  <span className="rounded-full bg-[var(--tile-4)] px-2 py-0.5 font-semibold">{n.format}</span>
                  {n.handle && <span className="font-semibold">{n.network === "website" ? n.handle : `@${n.handle}`}</span>}
                  <span className={`ml-auto rounded-full px-2 py-0.5 font-semibold ${n.we_do_it === "no" ? "bg-[var(--tile-1)]" : "bg-[var(--tile-2)]"}`}>{WE[n.we_do_it]}</span>
                </div>
                <h3 className="mt-2 font-bold">{n.topic}</h3>
                <p className="mt-1"><span className="font-semibold">Hook:</span> {n.hook}</p>
                <p className="mt-1 text-[var(--muted)]"><span className="font-semibold text-[var(--ink)]">Why it works:</span> {n.why_it_works}</p>
                <p className="mt-1"><span className="font-semibold">Our take:</span> {n.our_take}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {n.post_url && <a href={n.post_url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[var(--accent)] underline">Open post</a>}
                  {canEdit && (
                    <>
                      <form action={noteToIdea}>
                        <input type="hidden" name="id" value={n.id} />
                        <button className="btn-quiet !py-1 !text-xs">Turn into idea</button>
                      </form>
                      <form action={deleteNote} className="ml-auto">
                        <input type="hidden" name="id" value={n.id} />
                        <button className="text-xs font-semibold text-red-700 underline" aria-label={`Delete note: ${n.topic}`}>Delete</button>
                      </form>
                    </>
                  )}
                </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
