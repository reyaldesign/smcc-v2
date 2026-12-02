"use client";

import { useActionState } from "react";
import { saveAccount, saveClient, type SaveState } from "./actions";

type C = {
  id: number;
  name: string;
  industry: string;
  services: string;
  clickup_url: string | null;
  last_report_url: string | null;
  last_report_at: string | null;
  next_report_due: string | null;
};

const Status = ({ s }: { s: SaveState }) => (
  <span role="status" className="text-xs">
    {s.error && <span className="text-red-700">{s.error}</span>}
    {s.ok && <span className="text-green-800">Saved</span>}
  </span>
);

export function ClientForm({ c }: { c?: C }) {
  const [s, act, pending] = useActionState(saveClient, {});
  const f = (label: string, name: string, v: string | null | undefined, type = "text", help?: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <input name={name} type={type} defaultValue={v ?? ""} className="field" required={name === "name"} />
      {help && <span className="mt-0.5 block text-xs text-[var(--muted)]">{help}</span>}
    </label>
  );
  return (
    <form action={act} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={c?.id ?? 0} />
      {f("Client name", "name", c?.name)}
      {f("Industry", "industry", c?.industry, "text", "For the industry lens of trend research")}
      <div className="sm:col-span-2">{f("What they sell", "services", c?.services, "text", "For the services lens, so research ties to their real offers")}</div>
      {f("ClickUp list link", "clickup_url", c?.clickup_url, "url")}
      {f("Last report link", "last_report_url", c?.last_report_url, "url")}
      {f("Last report date", "last_report_at", c?.last_report_at, "date")}
      {f("Next report due", "next_report_due", c?.next_report_due, "date")}
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="btn">{c ? "Save client" : "Add client"}</button>
        <Status s={s} />
      </div>
    </form>
  );
}

export function AccountForm({ clientId }: { clientId: number }) {
  const [s, act, pending] = useActionState(saveAccount, {});
  return (
    <form action={act} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="client_id" value={clientId} />
      <label>
        <span className="label">Network</span>
        <select name="network" className="field">
          {["facebook", "instagram", "tiktok", "youtube", "linkedin", "pinterest", "googlebusiness", "other"].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Handle</span>
        <input name="handle" placeholder="without @" className="field" />
      </label>
      <label>
        <span className="label">Metricool brand ID</span>
        <input name="metricool_blog_id" inputMode="numeric" className="field" />
      </label>
      <button disabled={pending} className="btn-quiet">Add or update</button>
      <Status s={s} />
    </form>
  );
}
