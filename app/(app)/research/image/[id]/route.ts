import { requireClient } from "@/lib/access";
import { db } from "@/lib/db";

// Serves the saved copy of a competitor post's picture, only to people who can open that post's client.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { client } = await requireClient();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return new Response(null, { status: 404 });
  const { rows } = await db.query("select image_data, image_type from competitor_posts where id=$1 and client_id=$2 and image_data is not null", [id, client.id]);
  if (!rows[0]) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(rows[0].image_data), {
    headers: { "content-type": rows[0].image_type, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" },
  });
}
