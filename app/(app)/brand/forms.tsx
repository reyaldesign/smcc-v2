"use client";

import { useActionState } from "react";
import { importProfile, saveProfile, type SaveState } from "./actions";

type P = Record<string, string | string[] | null>;

const Status = ({ s }: { s: SaveState }) => (
  <span role="status" className="text-xs">
    {s.error && <span className="text-red-700">{s.error}</span>}
    {s.ok && <span className="text-green-800">{s.note ?? "Saved"}</span>}
  </span>
);

export function ProfileForm({ p, readOnly }: { p: P | null; readOnly: boolean }) {
  const [s, act, pending] = useActionState(saveProfile, {});
  const txt = (name: string, label: string, help?: string, rows = 2) => (
    <label className="block">
      <span className="label">{label}</span>
      <textarea name={name} rows={rows} defaultValue={String(p?.[name] ?? "")} readOnly={readOnly} className="field" />
      {help && <span className="mt-0.5 block text-xs text-[var(--muted)]">{help}</span>}
    </label>
  );
  const list = (name: string, label: string, hash = false) => (
    <label className="block">
      <span className="label">{label}</span>
      <textarea
        name={name}
        rows={2}
        readOnly={readOnly}
        defaultValue={((p?.[name] as string[] | undefined) ?? []).map((t) => (hash ? `#${t}` : t)).join(", ")}
        className="field"
      />
      <span className="mt-0.5 block text-xs text-[var(--muted)]">Separate with commas</span>
    </label>
  );
  return (
    <form action={act} className="grid gap-4 sm:grid-cols-2">
      {txt("voice", "Voice")}
      {txt("tone", "Tone")}
      {txt("audience", "Audience")}
      {txt("cta_style", "Call to action style")}
      {list("words_use", "Words to use")}
      {list("words_avoid", "Words to avoid")}
      {list("hashtags", "Approved hashtags", true)}
      {txt("colors", "Colors", "Names or hex codes")}
      {txt("fonts", "Fonts")}
      {txt("visual_notes", "Visual notes")}
      {txt("dos", "Do's", undefined, 3)}
      {txt("donts", "Don'ts", undefined, 3)}
      {!readOnly && (
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={pending} className="btn">Save brand profile</button>
          <Status s={s} />
        </div>
      )}
    </form>
  );
}

export function ImportForm() {
  const [s, act, pending] = useActionState(importProfile, {});
  return (
    <form action={act} className="flex flex-wrap items-end gap-3">
      <label>
        <span className="label">Excel file (.xlsx)</span>
        <input type="file" name="file" accept=".xlsx" required className="field" />
      </label>
      <button disabled={pending} className="btn-quiet">Import</button>
      <Status s={s} />
    </form>
  );
}
