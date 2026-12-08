import "server-only";

// Live competitor posts from Apify (public pages). One call per competitor, results come back in the same request.
export type CompetitorPost = {
  url: string;
  kind: "reel" | "video" | "carousel" | "image" | "photo" | "page";
  ext?: string; // the network's own post id, when it gives one
  published_at: string | null;
  caption: string;
  image: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  duration: number | null;
};
export type Fetched = { followers: number | null; posts: CompetitorPost[] };

export const RESEARCH_NETWORKS = ["instagram", "tiktok", "website"] as const;
const DAYS = 60;
const PER_COMPETITOR = 30;
const SITE_PAGES = 12;

// Hidden counts come back as -1 or missing: treat both as unknown.
const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
const s = (v: unknown): string => (typeof v === "string" ? v : "");
type Row = Record<string, unknown>;

export function fromInstagram(items: Row[]): CompetitorPost[] {
  return items
    .filter((i) => typeof i.url === "string" && i.url.includes("instagram.com"))
    .map((i) => {
      const video = i.type === "Video" || i.productType === "clips";
      return {
        url: i.url as string,
        kind: video ? "reel" : i.type === "Sidecar" ? "carousel" : "image",
        published_at: s(i.timestamp) || null,
        caption: s(i.caption),
        image: s(i.displayUrl) || null,
        views: n(i.videoPlayCount) ?? n(i.igPlayCount),
        likes: n(i.likesCount),
        comments: n(i.commentsCount),
        shares: null,
        saves: null,
        duration: n(i.videoDuration),
      };
    });
}

export function fromTikTok(items: Row[]): CompetitorPost[] {
  return items
    .filter((i) => typeof i.webVideoUrl === "string")
    .map((i) => {
      const meta = (i.videoMeta ?? {}) as Row;
      return {
        url: i.webVideoUrl as string,
        kind: "video",
        published_at: s(i.createTimeISO) || null,
        caption: s(i.text),
        image: s(meta.coverUrl) || null,
        views: n(i.playCount),
        likes: n(i.diggCount),
        comments: n(i.commentCount),
        shares: n(i.shareCount),
        saves: n(i.collectCount),
        duration: n(meta.duration),
      };
    });
}

// A crawled web page, kept in the same table as social posts: no numbers, no date, the title leads the text.
export function fromWebsite(items: Row[]): CompetitorPost[] {
  return items
    .filter((i) => typeof i.url === "string" && s(i.text).trim().length > 80)
    .map((i) => {
      const meta = (i.metadata ?? {}) as Row;
      const title = s(meta.title).trim() || s(meta.description).trim() || "Untitled page";
      return {
        url: i.url as string,
        kind: "page",
        published_at: null,
        caption: `${title}\n${s(i.text).trim().slice(0, 2000)}`,
        image: null,
        views: null,
        likes: null,
        comments: null,
        shares: null,
        saves: null,
        duration: null,
      };
    });
}

export async function run(actor: string, input: object): Promise<Row[]> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error("APIFY_TOKEN is not set on the server");
  const res = await fetch(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?timeout=240`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(250_000),
  });
  if (!res.ok) {
    throw new Error(res.status === 401 || res.status === 403 ? "Apify rejected the token" : res.status === 402 ? "Apify credit is used up" : `Apify error ${res.status}`);
  }
  return (await res.json()) as Row[];
}

export async function fetchCompetitor(network: string, handle: string): Promise<Fetched> {
  if (network === "instagram") {
    const url = `https://www.instagram.com/${handle}/`;
    const [posts, details] = await Promise.all([
      run("apify~instagram-scraper", { directUrls: [url], resultsType: "posts", resultsLimit: PER_COMPETITOR, onlyPostsNewerThan: `${DAYS} days` }),
      run("apify~instagram-scraper", { directUrls: [url], resultsType: "details", resultsLimit: 1 }),
    ]);
    return { followers: n(details[0]?.followersCount), posts: fromInstagram(posts) };
  }
  if (network === "tiktok") {
    const items = await run("clockworks~tiktok-scraper", {
      profiles: [handle], resultsPerPage: PER_COMPETITOR, profileSorting: "latest", profileScrapeSections: ["videos"], oldestPostDateUnified: `${DAYS} days`,
    });
    const fans = (items[0]?.authorMeta as Row | undefined)?.fans;
    return { followers: n(fans), posts: fromTikTok(items) };
  }
  if (network === "website") {
    // Plain HTTP crawler (no browser): cheapest. Stays on the start domain, home page plus the pages it links to.
    const items = await run("apify~website-content-crawler", {
      startUrls: [{ url: `https://${handle}` }], maxCrawlPages: SITE_PAGES, maxCrawlDepth: 1, crawlerType: "cheerio", maxResults: SITE_PAGES,
    });
    return { followers: null, posts: fromWebsite(items) };
  }
  throw new Error(`${network} is not supported yet`);
}

export function fromFacebook(items: Row[]): CompetitorPost[] {
  return items
    .filter((i) => typeof i.url === "string")
    .map((i) => {
      const media = (Array.isArray(i.media) ? i.media : []) as Row[];
      const first = media[0] ?? {};
      const url = i.url as string;
      const video = first.__typename === "Video" || url.includes("/reel/") || url.includes("/videos/");
      return {
        url,
        ext: s(i.postId) || undefined,
        kind: url.includes("/reel/") ? "reel" : video ? "video" : "photo",
        published_at: s(i.time) || null,
        caption: s(i.text),
        image: s(first.thumbnail) || null,
        views: n(i.viewsCount),
        likes: n(i.likes),
        comments: n(i.comments),
        shares: n(i.shares),
        saves: null,
        duration: null,
      };
    });
}

// Our own managed accounts: recent posts and the follower count, from public pages.
const OWN_DAYS = 30;
const OWN_LIMIT = 20;
export async function fetchOwn(network: string, handle: string): Promise<Fetched> {
  if (network === "instagram") {
    const url = `https://www.instagram.com/${handle}/`;
    const [posts, details] = await Promise.all([
      run("apify~instagram-scraper", { directUrls: [url], resultsType: "posts", resultsLimit: OWN_LIMIT, onlyPostsNewerThan: `${OWN_DAYS} days` }),
      run("apify~instagram-scraper", { directUrls: [url], resultsType: "details", resultsLimit: 1 }),
    ]);
    return { followers: n(details[0]?.followersCount), posts: fromInstagram(posts) };
  }
  if (network === "tiktok") {
    const items = await run("clockworks~tiktok-scraper", {
      profiles: [handle], resultsPerPage: OWN_LIMIT, profileSorting: "latest", profileScrapeSections: ["videos"], oldestPostDateUnified: `${OWN_DAYS} days`,
    });
    return { followers: n((items[0]?.authorMeta as Row | undefined)?.fans), posts: fromTikTok(items) };
  }
  if (network === "facebook") {
    // The handle is the page id Metricool already knows.
    const url = `https://www.facebook.com/${handle}`;
    const [posts, page] = await Promise.all([
      run("apify~facebook-posts-scraper", { startUrls: [{ url }], resultsLimit: OWN_LIMIT }),
      run("apify~facebook-pages-scraper", { startUrls: [{ url }] }),
    ]);
    return { followers: n(page[0]?.followers), posts: fromFacebook(posts) };
  }
  throw new Error(`${network} is not supported yet`);
}
