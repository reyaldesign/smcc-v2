// Small CSV reader (quotes, doubled quotes, commas and line breaks inside quotes). Enough for Metricool exports.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === "," || c === ";") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

export const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// A number like "1,234" or "12.5%" or "", as number or null.
export function num(v: string | undefined): number | null {
  const t = (v ?? "").replace(/[,%\s]/g, "");
  if (t === "" || t === "-") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// yyyy-mm-dd, yyyy/mm/dd, mm/dd/yyyy, or a full ISO time, as yyyy-mm-dd hh:mm:ss (UTC wall time as written). Null if unreadable.
export function when(v: string | undefined): string | null {
  const t = (v ?? "").trim();
  let m = t.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  let y, mo, d, h = "00", mi = "00", s = "00";
  if (m) [, y, mo, d, h = "00", mi = "00", s = "00"] = m;
  else if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/))) [, mo, d, y, h = "00", mi = "00", s = "00"] = m;
  else return null;
  const iso = `${y}-${mo!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
  if (Number.isNaN(Date.parse(iso))) return null;
  return `${iso} ${h!.padStart(2, "0")}:${mi}:${s}`;
}
