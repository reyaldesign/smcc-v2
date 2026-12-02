"use server";

import { revalidatePath } from "next/cache";
import ExcelJS from "exceljs";
import { z } from "zod";
import { requireWriter } from "@/lib/access";
import { db } from "@/lib/db";

export type SaveState = { ok?: boolean; error?: string; note?: string };

const list = (v: string) =>
  [...new Set(v.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean))].slice(0, 100);
const tags = (v: string) => list(v).map((t) => t.replace(/^#/, "").toLowerCase()).filter((t) => /^[\w]{1,60}$/.test(t));

const long = z.string().trim().max(4000);
const schema = z.object({
  voice: long, tone: long, audience: long, cta_style: long, colors: long, fonts: long, visual_notes: long, dos: long, donts: long,
  words_use: z.string().max(4000), words_avoid: z.string().max(4000), hashtags: z.string().max(4000),
});

type Profile = {
  voice: string; tone: string; audience: string; cta_style: string; colors: string; fonts: string; visual_notes: string;
  dos: string; donts: string; words_use: string[]; words_avoid: string[]; hashtags: string[];
};

async function store(clientId: number, p: Profile, source: string, by: string) {
  await db.query(
    `insert into brand_profiles (client_id, voice, tone, audience, cta_style, colors, fonts, visual_notes, dos, donts, words_use, words_avoid, hashtags, source, updated_by, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15, now())
     on conflict (client_id) do update set voice=excluded.voice, tone=excluded.tone, audience=excluded.audience, cta_style=excluded.cta_style,
       colors=excluded.colors, fonts=excluded.fonts, visual_notes=excluded.visual_notes, dos=excluded.dos, donts=excluded.donts,
       words_use=excluded.words_use, words_avoid=excluded.words_avoid, hashtags=excluded.hashtags, source=excluded.source,
       updated_by=excluded.updated_by, updated_at=now()`,
    [clientId, p.voice, p.tone, p.audience, p.cta_style, p.colors, p.fonts, p.visual_notes, p.dos, p.donts, p.words_use, p.words_avoid, p.hashtags, source, by],
  );
}

export async function saveProfile(_prev: SaveState, fd: FormData): Promise<SaveState> {
  const { user, client } = await requireWriter();
  try {
    const f = schema.parse(Object.fromEntries(fd));
    await store(client.id, { ...f, words_use: list(f.words_use), words_avoid: list(f.words_avoid), hashtags: tags(f.hashtags) }, "manual", user.email);
  } catch (e) {
    return { error: e instanceof z.ZodError ? "A field is too long" : "Could not save" };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

// Which spreadsheet label fills which field. Matching ignores case and punctuation.
const ALIASES: Record<keyof Profile, string[]> = {
  voice: ["voice", "brand voice"],
  tone: ["tone", "tone of voice"],
  audience: ["audience", "target audience"],
  cta_style: ["cta", "cta style", "call to action", "call to action style"],
  colors: ["colors", "colours", "brand colors", "brand colours", "palette"],
  fonts: ["fonts", "typography", "brand fonts"],
  visual_notes: ["visual notes", "visuals", "visual style"],
  dos: ["dos", "do", "do's", "dos and donts"],
  donts: ["donts", "dont", "don'ts"],
  words_use: ["words to use", "vocabulary to use", "use", "preferred words"],
  words_avoid: ["words to avoid", "vocabulary to avoid", "avoid", "banned words"],
  hashtags: ["hashtags", "approved hashtags"],
};
const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const cellText = (v: ExcelJS.CellValue): string => {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v);
};

// Reads two layouts: label in column A with the answer beside it, or a header row with one row per client
// (a "Client" column picks this client's row). Returns what it found, so the team can review before relying on it.
export async function importProfile(_prev: SaveState, fd: FormData): Promise<SaveState> {
  const { user, client } = await requireWriter();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an .xlsx file" };
  if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 5_000_000) return { error: "Use an .xlsx file under 5 MB" };

  const found: Partial<Record<keyof Profile, string>> = {};
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sheet = wb.worksheets[0];
    if (!sheet) return { error: "The workbook is empty" };
    const rows: string[][] = [];
    sheet.eachRow((row) => rows.push((row.values as ExcelJS.CellValue[]).slice(1).map(cellText)));

    const field = (label: string) => (Object.keys(ALIASES) as (keyof Profile)[]).find((k) => ALIASES[k].includes(norm(label)));
    const headerHits = rows[0]?.filter((h) => field(h)).length ?? 0;
    if (headerHits >= 2) {
      const clientCol = rows[0].findIndex((h) => ["client", "client name", "brand", "account"].includes(norm(h)));
      const row = clientCol >= 0 ? rows.slice(1).find((r) => norm(r[clientCol]) === norm(client.name)) : rows[1];
      if (!row) return { error: `No row for "${client.name}" in the first sheet` };
      rows[0].forEach((h, i) => {
        const k = field(h);
        if (k && row[i]?.trim()) found[k] = row[i].trim();
      });
    } else {
      for (const r of rows) {
        const k = field(r[0] ?? "");
        const v = r.slice(1).find((c) => c.trim());
        if (k && v) found[k] = v.trim();
      }
    }
  } catch {
    return { error: "Could not read that file" };
  }

  const got = Object.keys(found);
  if (got.length === 0) return { error: "No known fields found. Expected labels like Voice, Tone, Audience, Hashtags" };
  // Keep anything the file does not mention.
  const { rows: cur } = await db.query("select * from brand_profiles where client_id=$1", [client.id]);
  const c = cur[0] ?? {};
  const s = (k: keyof Profile) => String(found[k] ?? c[k] ?? "");
  const l = (k: "words_use" | "words_avoid") => (found[k] ? list(found[k]!) : (c[k] ?? []));
  await store(
    client.id,
    {
      voice: s("voice"), tone: s("tone"), audience: s("audience"), cta_style: s("cta_style"), colors: s("colors"), fonts: s("fonts"),
      visual_notes: s("visual_notes"), dos: s("dos"), donts: s("donts"),
      words_use: l("words_use"), words_avoid: l("words_avoid"), hashtags: found.hashtags ? tags(found.hashtags) : (c.hashtags ?? []),
    },
    "excel",
    user.email,
  );
  await db.query("insert into imports (client_id, kind, filename, rows, created_by) values ($1,'profile_xlsx',$2,$3,$4)", [client.id, file.name.slice(0, 200), got.length, user.email]);
  revalidatePath("/", "layout");
  return { ok: true, note: `Filled ${got.length} fields: ${got.join(", ")}` };
}
