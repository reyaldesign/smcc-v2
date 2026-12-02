import { requireClient } from "@/lib/access";
import { db } from "@/lib/db";
import { ImportForm, ProfileForm } from "./forms";

export default async function Brand() {
  const { user, client } = await requireClient();
  const { rows } = await db.query("select * from brand_profiles where client_id=$1", [client.id]);
  const readOnly = user.role === "viewer";

  return (
    <>
      <h1 className="display text-3xl font-semibold tracking-tight">Brand profile: {client.name}</h1>
      <p className="mb-5 mt-1 text-sm text-[var(--muted)]">
        Everything the app writes for this client reads this first, and is checked against it. It is never used for another client.
      </p>

      {!readOnly && (
        <section className="card mb-5 p-5">
          <h2 className="mb-1 display text-base font-semibold">Import from Excel</h2>
          <p className="mb-3 text-xs text-[var(--muted)]">
            Either a sheet with labels in the first column (Voice, Tone, Audience, Hashtags...) and the answer beside each, or a header row with one row per client. Fields the file does not mention keep their value.
          </p>
          <ImportForm />
        </section>
      )}

      <section className="card p-5">
        <ProfileForm key={rows[0]?.updated_at?.toString() ?? "new"} p={rows[0] ?? null} readOnly={readOnly} />
      </section>
    </>
  );
}
