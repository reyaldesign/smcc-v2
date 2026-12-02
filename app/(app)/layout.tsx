import { currentClient, requireUser } from "@/lib/access";
import { logout, switchClient } from "./actions";
import { MobileBar, Sidebar } from "./sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { client, all } = await currentClient(user);
  const common = { admin: user.role === "admin", clients: all, current: client?.id, switchAction: switchClient, logoutAction: logout };

  return (
    <div className="min-h-screen md:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[var(--brand)] focus:shadow-lg"
      >
        Skip to content
      </a>
      <Sidebar {...common} userName={user.name} userEmail={user.email} />
      <div className="min-w-0 flex-1">
        <MobileBar {...common} />
        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 outline-none md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
