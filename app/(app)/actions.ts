"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { signOut } from "@/auth";
import { clientsFor, requireUser } from "@/lib/access";

// Switching client changes the whole workspace. The id is checked against the clients this person may open,
// so a forged value cannot open someone else's client.
export async function switchClient(fd: FormData) {
  const user = await requireUser();
  const id = Number(fd.get("id"));
  if ((await clientsFor(user)).some((c) => c.id === id)) {
    (await cookies()).set("client", String(id), { httpOnly: true, sameSite: "lax", path: "/" });
  }
  revalidatePath("/", "layout");
}

export async function logout() {
  await signOut({ redirectTo: "/login" });
}
