import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { googleEnabled, signIn } from "@/auth";

const input = "field mt-3";
const button = "btn mt-4 w-full";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--brand)] p-4" style={{ backgroundImage: "radial-gradient(60% 50% at 100% 0%, rgba(196,19,47,.28), transparent)" }}>
      <div className="card w-full max-w-sm p-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/reyal-mark.png" alt="" width={44} height={49} className="mb-4 h-14 w-auto rounded-2xl bg-[var(--brand)] p-3" />
        <h1 className="display text-2xl font-extrabold tracking-tight">Social Media Command Center</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Reyal Design team only</p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            Sign in failed. Check your email and password, or ask an admin for access.
          </p>
        )}
        <form
          action={async (fd: FormData) => {
            "use server";
            try {
              await signIn("credentials", { email: fd.get("email"), password: fd.get("password"), redirectTo: "/" });
            } catch (e) {
              if (e instanceof AuthError) redirect("/login?error=1");
              throw e; // the success redirect is thrown too
            }
          }}
        >
          <input name="email" type="email" autoComplete="username" placeholder="Email" aria-label="Email" required className={input} />
          <input name="password" type="password" autoComplete="current-password" placeholder="Password" aria-label="Password" required className={input} />
          <button className={button}>Sign in</button>
        </form>
        {googleEnabled && (
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/" });
            }}
          >
            <button className="btn-quiet mt-3 w-full">Sign in with Google</button>
          </form>
        )}
      </div>
    </main>
  );
}
