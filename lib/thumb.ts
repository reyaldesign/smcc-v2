import "server-only";

// Competitor picture links expire in days and often refuse to load on other sites, so we keep our own copy.
// The address comes from a scraper, so only the networks' own image hosts are fetched.
const HOSTS = [".cdninstagram.com", ".fbcdn.net", ".tiktokcdn.com", ".tiktokcdn-us.com", ".tiktokv.com", ".tiktokv.us"];
const MAX_BYTES = 2_000_000;

export async function fetchThumb(raw: string): Promise<{ data: Buffer; type: string } | null> {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || !HOSTS.some((h) => u.hostname.endsWith(h))) return null;
    const res = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(15_000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(jpeg|png|webp)/.test(type)) return null;
    const data = Buffer.from(await res.arrayBuffer());
    return data.length > 0 && data.length <= MAX_BYTES ? { data, type: type.split(";")[0] } : null;
  } catch {
    return null;
  }
}
