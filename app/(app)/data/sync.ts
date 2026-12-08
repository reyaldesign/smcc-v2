"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireWriter } from "@/lib/access";
import { syncClients } from "@/lib/sync";

// This client only: waits for it (a couple of minutes at most).
export async function syncThisClient() {
  const { client } = await requireWriter();
  await syncClients(client.id);
  revalidatePath("/data");
}

// Everyone: starts in the background and returns at once.
export async function syncAllClients() {
  await requireAdmin();
  void syncClients();
  revalidatePath("/data");
}
