import Link from "next/link";
import { PERIODS, type Period } from "@/lib/overview";
import LinkPending from "./link-pending";

// Last 7, 30 or 90 days. Plain links, so the sidebar stays put and only the page content changes.
export default function PeriodTabs({ base, days, extra = "" }: { base: string; days: Period; extra?: string }) {
  return (
    <div role="group" aria-label="Period" className="no-print inline-flex rounded-full border border-[var(--line)] bg-[var(--surface)] p-1 text-sm font-semibold">
      {PERIODS.map((p) => (
        <Link
          key={p}
          href={`${base}?days=${p}${extra}`}
          prefetch
          aria-current={p === days ? "true" : undefined}
          className={`inline-flex items-center rounded-full px-3.5 py-1.5 ${p === days ? "bg-[var(--brand)] text-white" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
        >
          Last {p} days
          <LinkPending />
        </Link>
      ))}
    </div>
  );
}
