"use client";

import { useActionState } from "react";
import { addIdea, generateIdeas, type IdeaState } from "./actions";

const NETS = ["facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest", "googlebusiness"];

const Status = ({ s }: { s: IdeaState }) => (
  <span role="status" className="text-xs">
    {s.error && <span className="text-red-700">{s.error}</span>}
    {s.ok && <span className="text-green-800">{s.note ?? "Added"}</span>}
  </span>
);

const NetSelect = ({ any }: { any: string }) => (
  <select name="network" className="field" aria-label="Platform">
    <option value="">{any}</option>
    {NETS.map((n) => (
      <option key={n}>{n}</option>
    ))}
  </select>
);

export function AddForm() {
  const [s, act, pending] = useActionState(addIdea, {});
  return (
    <form action={act} className="grid gap-3 sm:grid-cols-[2fr_1fr]">
      <label>
        <span className="label">Idea</span>
        <input name="title" required maxLength={140} className="field" />
      </label>
      <label>
        <span className="label">Platform</span>
        <NetSelect any="Any platform" />
      </label>
      <label className="sm:col-span-2">
        <span className="label">Notes (angle, format, hook)</span>
        <textarea name="notes" rows={2} maxLength={1000} className="field" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="btn">Add idea</button>
        <Status s={s} />
      </div>
    </form>
  );
}

export function GenerateForm() {
  const [s, act, pending] = useActionState(generateIdeas, {});
  return (
    <form action={act} className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr]">
      <label>
        <span className="label">How many</span>
        <input name="count" type="number" min={1} max={8} defaultValue={5} className="field" />
      </label>
      <label>
        <span className="label">Platform</span>
        <NetSelect any="Mixed" />
      </label>
      <label>
        <span className="label">Focus (optional)</span>
        <input name="focus" maxLength={300} placeholder="e.g. a new service, a season, a launch" className="field" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-3">
        <button disabled={pending} className="btn">{pending ? "Writing ideas..." : "Generate with AI"}</button>
        <Status s={s} />
      </div>
    </form>
  );
}
