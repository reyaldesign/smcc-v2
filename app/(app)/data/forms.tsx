"use client";

import { useActionState } from "react";
import { importDaily, importPosts, type SaveState } from "./actions";

const NETWORKS = ["facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest", "googlebusiness", "other"];

export function CsvForm({ kind }: { kind: "posts" | "daily" }) {
  const [s, act, pending] = useActionState(kind === "posts" ? importPosts : importDaily, {} as SaveState);
  return (
    <form action={act} className="flex flex-wrap items-end gap-3">
      <label>
        <span className="label">Network (used when the file has no network column)</span>
        <select name="network" className="field">
          {NETWORKS.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">CSV file</span>
        <input type="file" name="file" accept=".csv" required className="field" />
      </label>
      <button disabled={pending} className="btn">Import</button>
      <span role="status" className="text-xs">
        {s.error && <span className="text-red-700">{s.error}</span>}
        {s.ok && <span className="text-green-800">{s.note}</span>}
      </span>
    </form>
  );
}
