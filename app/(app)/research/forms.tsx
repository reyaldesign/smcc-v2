"use client";

import { useActionState } from "react";
import { addCompetitor, runResearch, type ResState } from "./actions";

const Status = ({ s }: { s: ResState }) => (
  <span role="status" className="text-xs">
    {s.error && <span className="text-red-700">{s.error}</span>}
    {s.ok && <span className="text-green-800">{s.note}</span>}
  </span>
);

export function AddCompetitorForm() {
  const [s, act, pending] = useActionState(addCompetitor, {});
  return (
    <form action={act} className="flex flex-wrap items-end gap-3">
      <label>
        <span className="label">Network</span>
        <select name="network" className="field">
          <option>instagram</option>
          <option>tiktok</option>
          <option>website</option>
        </select>
      </label>
      <label>
        <span className="label">Handle, profile link or website</span>
        <input name="handle" required placeholder="@example or example.com" className="field" />
      </label>
      <label>
        <span className="label">Name (optional)</span>
        <input name="name" maxLength={80} className="field" />
      </label>
      <button disabled={pending} className="btn-quiet">Add competitor</button>
      <Status s={s} />
    </form>
  );
}

export function RunButton() {
  const [s, act, pending] = useActionState(runResearch, {});
  return (
    <form action={act} className="flex flex-wrap items-center gap-3">
      <button disabled={pending} className="btn">{pending ? "Researching, this can take a minute..." : "Run research"}</button>
      <Status s={s} />
    </form>
  );
}
