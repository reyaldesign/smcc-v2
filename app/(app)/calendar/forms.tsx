"use client";

import { useActionState } from "react";
import { addItem } from "./actions";

const NETS = ["facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest", "googlebusiness"];

export function AddItemForm({ defaultDay, ideas }: { defaultDay: string; ideas: { id: number; title: string }[] }) {
  const [s, act, pending] = useActionState(addItem, {});
  return (
    <form action={act} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label>
        <span className="label">Date</span>
        <input name="day" type="date" required defaultValue={defaultDay} className="field" />
      </label>
      <label>
        <span className="label">From an approved idea (optional)</span>
        <select name="idea_id" className="field">
          <option value="">None</option>
          {ideas.map((i) => (
            <option key={i.id} value={i.id}>{i.title}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Title (blank uses the idea)</span>
        <input name="title" maxLength={140} className="field" />
      </label>
      <label>
        <span className="label">Platform</span>
        <select name="network" className="field">
          <option value="">Any platform</option>
          {NETS.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label className="sm:col-span-2 lg:col-span-4">
        <span className="label">Notes</span>
        <input name="notes" maxLength={1000} className="field" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
        <button disabled={pending} className="btn">Add to calendar</button>
        <span role="status" className="text-xs">
          {s.error && <span className="text-red-700">{s.error}</span>}
          {s.ok && <span className="text-green-800">Added</span>}
        </span>
      </div>
    </form>
  );
}
