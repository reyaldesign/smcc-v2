import "server-only";
import { db } from "./db";
import { fetchOwn, type CompetitorPost } from "./apify";

const NETWORKS = ["instagram", "tiktok", "facebook"];
const PARALLEL = 3;

// The id inside a post link, so a post Metricool already stored is updated instead of duplicated.
function postKey(network: string, p: CompetitorPost): string | null {
  if (network === "facebook") return p.ext ?? null;
  const m = network === "instagram" ? p.url.match(/instagram\.com\/(?:p|reel|tv)\/([^/?#]+)/) : p.url.match(/\/video\/(\d+)/);
  return m ? m[1] : null;
}

async function savePost(clientId: number, network: string, p: CompetitorPost) {
  if (!p.published_at) return;
  const k = postKey(network, p);
  let url = p.url;
  if (k) {
    const { rows } = await db.query("select url from posts where client_id=$1 and network=$2 and url like '%'||$3||'%' limit 1", [clientId, network, k]);
    if (rows[0]) url = rows[0].url;
  }
  // Public pages never show reach, so reach and anything we did not get stay as Metricool or an import left them.
  await db.query(
    `insert into posts (client_id, network, url, kind, published_at, caption, image, views, likes, comments, shares, saves)
     values ($1,$2,$3,$4,$5::timestamptz at time zone 'America/New_York',$6,$7,$8,$9,$10,$11,$12)
     on conflict (client_id, network, url) do update set
       views = coalesce(excluded.views, posts.views), likes = coalesce(excluded.likes, posts.likes),
       comments = coalesce(excluded.comments, posts.comments), shares = coalesce(excluded.shares, posts.shares),
       saves = coalesce(excluded.saves, posts.saves), image = coalesce(posts.image, excluded.image),
       caption = case when posts.caption = '' then excluded.caption else posts.caption end`,
    [clientId, network, url, p.kind, p.published_at, p.caption, p.image, p.views, p.likes, p.comments, p.shares, p.saves],
  );
}

async function syncAccount(clientId: number, network: string, handle: string) {
  try {
    const got = await fetchOwn(network, handle);
    for (const p of got.posts) await savePost(clientId, network, p);
    if (got.followers !== null) {
      await db.query(
        `insert into daily_metrics (client_id, network, metric, day, value) values ($1,$2,'followers',(now() at time zone 'America/New_York')::date,$3)
         on conflict (client_id, network, metric, day) do update set value = excluded.value`,
        [clientId, network, got.followers],
      );
    }
    await db.query("insert into sync_runs (client_id, network, ok, posts) values ($1,$2,true,$3)", [clientId, network, got.posts.length]);
  } catch (e) {
    await db.query("insert into sync_runs (client_id, network, ok, message) values ($1,$2,false,$3)", [clientId, network, (e as Error).message.slice(0, 300)]);
  }
}

// clientId omitted = every active client.
export async function syncClients(clientId?: number) {
  const { rows } = await db.query(
    `select s.client_id, s.network, s.handle from social_accounts s join clients c on c.id = s.client_id
     where not c.archived and s.handle is not null and s.network = any($1) and ($2::int is null or s.client_id = $2) order by s.client_id, s.network`,
    [NETWORKS, clientId ?? null],
  );
  for (let i = 0; i < rows.length; i += PARALLEL) {
    await Promise.all(rows.slice(i, i + PARALLEL).map((r) => syncAccount(r.client_id, r.network, r.handle)));
  }
  return rows.length;
}

// Once a day, early morning in the agency's time zone. Checked every 20 minutes so a restart does not skip a day.
export function startDailySync() {
  const g = globalThis as unknown as { syncTimer?: NodeJS.Timeout };
  if (g.syncTimer || !process.env.APIFY_TOKEN) return;
  g.syncTimer = setInterval(async () => {
    const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "America/New_York" }).format(new Date()));
    if (hour < 6) return;
    const { rows } = await db.query("select 1 from sync_runs where (ran_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date limit 1");
    if (rows.length === 0) await syncClients().catch(() => {});
  }, 20 * 60_000);
}
