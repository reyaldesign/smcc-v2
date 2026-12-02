import { requireAdmin } from "@/lib/access";
import { db } from "@/lib/db";
import { UserForm } from "./forms";

export default async function Team() {
  await requireAdmin();
  const [{ rows: users }, { rows: clients }, { rows: access }] = await Promise.all([
    db.query("select id, name, email, role, active, to_char(last_login,'YYYY-MM-DD') as last_login from users order by active desc, name"),
    db.query("select id, name from clients where not archived order by name"),
    db.query("select user_id, client_id from client_access"),
  ]);

  return (
    <>
      <h1 className="display text-3xl font-semibold tracking-tight">Team</h1>
      <p className="mb-5 mt-1 text-sm text-[var(--muted)]">
        Each person signs in as themselves and sees only the clients you tick. Google sign-in, when switched on, works only for emails listed here.
      </p>

      <details className="card mb-5 p-5">
        <summary className="cursor-pointer display text-base font-semibold">Add a person</summary>
        <div className="mt-4"><UserForm clients={clients} /></div>
      </details>

      <div className="space-y-3">
        {users.map((u) => (
          <details key={u.id} className={`card p-4 ${u.active ? "" : "opacity-60"}`}>
            <summary className="flex cursor-pointer flex-wrap items-center gap-3 display text-base font-semibold">
              {u.name}
              <span className="font-normal text-[var(--muted)]">{u.email}</span>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold capitalize">{u.role}</span>
              {!u.active && <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800">Blocked</span>}
              <span className="ml-auto text-xs font-normal text-[var(--muted)]">{u.last_login ? `Last sign-in ${u.last_login}` : "Never signed in"}</span>
            </summary>
            <div className="mt-4">
              <UserForm u={{ ...u, clients: access.filter((a) => a.user_id === u.id).map((a) => a.client_id) }} clients={clients} />
            </div>
          </details>
        ))}
      </div>
    </>
  );
}
