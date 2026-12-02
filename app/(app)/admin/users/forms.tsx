"use client";

import { useActionState } from "react";
import { createUser, updateUser, type SaveState } from "./actions";

type U = { id: number; name: string; email: string; role: string; active: boolean; clients: number[] };
type C = { id: number; name: string };

const Status = ({ s }: { s: SaveState }) => (
  <span role="status" className="text-xs">
    {s.error && <span className="text-red-700">{s.error}</span>}
    {s.ok && <span className="text-green-800">Saved</span>}
  </span>
);

export function UserForm({ u, clients }: { u?: U; clients: C[] }) {
  const [s, act, pending] = useActionState(u ? updateUser : createUser, {});
  return (
    <form action={act} className="grid gap-3 sm:grid-cols-2">
      {u && <input type="hidden" name="id" value={u.id} />}
      <label>
        <span className="label">Name</span>
        <input name="name" defaultValue={u?.name} required className="field" />
      </label>
      <label>
        <span className="label">Email</span>
        <input name="email" type="email" defaultValue={u?.email} readOnly={!!u} required className="field read-only:bg-zinc-50" />
      </label>
      <label>
        <span className="label">Role</span>
        <select name="role" defaultValue={u?.role ?? "team"} className="field">
          <option value="admin">Admin: every client, manages team and clients</option>
          <option value="team">Team: works inside assigned clients</option>
          <option value="viewer">View only: assigned clients</option>
        </select>
      </label>
      <label>
        <span className="label">{u ? "New password (leave empty to keep)" : "First password"}</span>
        <input name="password" type="password" autoComplete="new-password" minLength={10} className="field" />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="label">Clients this person can open (admins always see all)</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {clients.map((c) => (
            <label key={c.id} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name="client" value={c.id} defaultChecked={u?.clients.includes(c.id)} />
              {c.name}
            </label>
          ))}
          {clients.length === 0 && <span className="text-sm text-[var(--muted)]">Add clients first.</span>}
        </div>
      </fieldset>
      {u && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={u.active} /> Can sign in
        </label>
      )}
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="btn">{u ? "Save" : "Add person"}</button>
        <Status s={s} />
      </div>
    </form>
  );
}
