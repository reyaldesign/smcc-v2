import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const run = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((ok, bad) => scrypt(pw, salt, 64, (e, k) => (e ? bad(e) : ok(k))));

// "salt:hash", both hex. scrypt is in Node itself, so no extra package.
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await run(pw, salt)).toString("hex")}`;
}

export async function checkPassword(pw: string, stored: string | null) {
  if (!stored) return false;
  const [s, h] = stored.split(":");
  if (!s || !h) return false;
  const want = Buffer.from(h, "hex");
  const got = await run(pw, Buffer.from(s, "hex"));
  return want.length === got.length && timingSafeEqual(want, got);
}
