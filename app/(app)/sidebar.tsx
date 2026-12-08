"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Client } from "@/lib/access";
import LinkPending from "./link-pending";
import Switcher from "./switcher";

type Item = { href?: string; label: string; icon?: string; soon?: boolean; sub?: boolean; admin?: boolean };
type Group = { title: string; items: Item[] };

const GROUPS: Group[] = [
  {
    title: "Analytics",
    items: [
      { href: "/", label: "Overview", icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" },
      { href: "/platforms", label: "Platforms", icon: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" },
      { href: "/posts", label: "Posts", icon: "M5 6h14M5 12h14M5 18h9" },
    ],
  },
  {
    title: "Strategy",
    items: [
      { label: "Content Planner", icon: "M5 4h5v16H5zM14 4h5v9h-5z", soon: true },
      { href: "/ideas", label: "Ideas", sub: true },
      { href: "/research", label: "Research", sub: true },
      { label: "Develop", soon: true, sub: true },
      { label: "Film", soon: true, sub: true },
      { href: "/calendar", label: "Calendar", sub: true },
      { label: "Trending Topics", icon: "M13 3L5 14h6l-1 7 8-11h-6z", soon: true },
    ],
  },
  {
    title: "Workspace",
    items: [
      { href: "/brand", label: "Brand", icon: "M12 3a9 9 0 100 18 3 3 0 003-3c0-1.7-1-2-2-2h-2a2 2 0 010-4h5a4 4 0 004-4 8 8 0 00-8-5z" },
      { href: "/data", label: "Data", icon: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" },
    ],
  },
  {
    title: "Admin",
    items: [
      { href: "/admin/clients", label: "Clients", admin: true, icon: "M4 21V8l8-5 8 5v13M9 21v-6h6v6" },
      { href: "/admin/users", label: "Team", admin: true, icon: "M16 11a4 4 0 10-8 0M4 21a8 8 0 0116 0" },
    ],
  },
];

const Ico = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

function useItems(admin: boolean) {
  return GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.admin || admin) })).filter((g) => g.items.length > 0);
}

const isActive = (path: string, href?: string) => !!href && (href === "/" ? path === "/" : path.startsWith(href));

export function Sidebar({
  admin,
  clients,
  current,
  switchAction,
  logoutAction,
  userName,
  userEmail,
}: {
  admin: boolean;
  clients: Client[];
  current?: number;
  switchAction: (fd: FormData) => Promise<void>;
  logoutAction: () => Promise<void>;
  userName: string;
  userEmail: string;
}) {
  const path = usePathname();
  return (
    <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto bg-[var(--brand)] p-4 text-white md:flex">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/reyal-logo.webp" alt="Reyal Design" width={300} height={49} className="mb-5 h-7 w-auto self-start" />
      <Switcher clients={clients} current={current} action={switchAction} variant="sidebar" />
      <nav aria-label="Main" className="mt-6 flex-1 space-y-5">
        {useItems(admin).map((g) => (
          <div key={g.title}>
            <div className="mb-1.5 px-3 text-[14px] font-semibold uppercase tracking-wider text-white/60">{g.title}</div>
            <ul className="space-y-0.5">
              {g.items.map((i) => (
                <li key={i.label}>
                  {i.href ? (
                    <Link
                      href={i.href}
                      prefetch
                      aria-current={isActive(path, i.href) ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold ${i.sub ? "ml-5" : ""} ${isActive(path, i.href) ? "bg-[var(--tile-1)] text-[var(--brand)]" : "text-white/80 hover:bg-[var(--brand-2)] hover:text-white"}`}
                    >
                      {i.icon && <Ico d={i.icon} />}
                      {i.label}
                      <LinkPending />
                    </Link>
                  ) : (
                    <span aria-disabled="true" className={`flex items-center gap-3 rounded-xl px-3 py-1.5 text-sm text-white/60 ${i.sub ? "ml-8 py-1" : "font-semibold"}`}>
                      {i.icon && <Ico d={i.icon} />}
                      {i.label}
                      <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[14px] font-semibold text-white/70">Soon</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <form action={logoutAction} className="mt-4 flex items-center gap-3 border-t border-white/15 pt-4">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--tile-1)] text-sm font-extrabold text-[var(--brand)]">
          {userName.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{userName}</span>
          <span className="block truncate text-xs text-white/60">{userEmail}</span>
        </span>
        <button aria-label="Sign out" title="Sign out" className="rounded-lg p-2 text-white/75 hover:bg-[var(--brand-2)] hover:text-white">
          <Ico d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" />
        </button>
      </form>
    </aside>
  );
}

// Phones: client picker on top, the pages as a scrolling row of pills.
export function MobileBar({
  admin,
  clients,
  current,
  switchAction,
  logoutAction,
}: {
  admin: boolean;
  clients: Client[];
  current?: number;
  switchAction: (fd: FormData) => Promise<void>;
  logoutAction: () => Promise<void>;
}) {
  const path = usePathname();
  const links = useItems(admin).flatMap((g) => g.items).filter((i) => i.href);
  return (
    <div className="no-print bg-[var(--brand)] p-3 md:hidden">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Switcher clients={clients} current={current} action={switchAction} variant="sidebar" />
        </div>
        <form action={logoutAction}>
          <button aria-label="Sign out" className="rounded-lg p-2 text-white/80 hover:bg-[var(--brand-2)]">
            <Ico d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" />
          </button>
        </form>
      </div>
      <nav aria-label="Main" className="-mx-3 mt-3 flex gap-2 overflow-x-auto px-3">
        {links.map((i) => (
          <Link
            key={i.href}
            href={i.href!}
            aria-current={isActive(path, i.href) ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${isActive(path, i.href) ? "bg-[var(--tile-1)] text-[var(--brand)]" : "bg-white/10 text-white/85"}`}
          >
            {i.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
