"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LinkPending from "./link-pending";

const items = [
  { href: "/", label: "Command center" },
  { href: "/brand", label: "Brand" },
  { href: "/data", label: "Data" },
  { href: "/admin/clients", label: "Clients", admin: true },
  { href: "/admin/users", label: "Team", admin: true },
];

// Dark top navigation. Admin-only links are not rendered for other roles (the pages also check on the server).
export default function TopNav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex items-center gap-1 overflow-x-auto">
      {items
        .filter((i) => !i.admin || admin)
        .map((i) => {
          const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              prefetch
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center rounded-lg px-3 py-2 text-[13px] font-semibold ${active ? "bg-[var(--brand-3)] text-white" : "text-white/75 hover:bg-[var(--brand-2)] hover:text-white"}`}
            >
              {i.label}
              <LinkPending />
            </Link>
          );
        })}
    </nav>
  );
}
