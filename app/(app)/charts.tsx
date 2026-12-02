"use client";

import { useState } from "react";
import { exact, fmt } from "@/lib/fmt";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// Average post views by weekday. The best day is the dark bar; point at any bar for the exact number.
export function WeekdayBars({ avg, top }: { avg: (number | null)[]; top: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...avg.map((v) => v ?? 0));
  return (
    <div>
      <ul className="flex h-44 items-end gap-2" aria-label="Average views by weekday">
        {avg.map((v, i) => (
          <li
            key={i}
            className="relative flex h-full flex-1 flex-col items-center justify-end"
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
          >
            {hover === i && (
              <span aria-hidden="true" className="pointer-events-none absolute -top-1 z-10 -translate-y-full whitespace-nowrap rounded-lg border border-[var(--line)] bg-white px-2 py-1 text-xs shadow-lg">
                <b>{v === null ? "No posts" : exact(Math.round(v))}</b> <span className="text-[var(--muted)]">{FULL[i]}</span>
              </span>
            )}
            {top === i && <span className="mb-1 text-xs font-bold tabular-nums">{fmt(Math.round(v ?? 0))}</span>}
            <div
              className="w-full max-w-9 rounded-full"
              style={{ height: `${v === null ? 4 : Math.max(5, (v / max) * 100)}%`, background: top === i ? "var(--brand-3)" : "#eadfd2" }}
            />
            <span className="sr-only">{v === null ? `${FULL[i]}: no posts` : `${FULL[i]}: ${exact(Math.round(v))} average views`}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2 text-xs text-[var(--muted)]" aria-hidden="true">
        {DAYS.map((d) => (
          <span key={d} className="flex-1 text-center">{d}</span>
        ))}
      </div>
    </div>
  );
}

// Half-circle of ticks, filled up to the share. Not interactive: the number and the words beside it say the same thing.
export function Gauge({ value, label }: { value: number; label: string }) {
  const N = 44, cx = 110, cy = 105, r1 = 62, r2 = 98;
  const filled = Math.round(value * N);
  return (
    <svg viewBox="0 0 220 120" className="mx-auto w-full max-w-64" role="img" aria-label={label}>
      {Array.from({ length: N }, (_, i) => {
        const a = Math.PI + (i / (N - 1)) * Math.PI;
        return (
          <line
            key={i}
            x1={cx + r1 * Math.cos(a)}
            y1={cy + r1 * Math.sin(a)}
            x2={cx + r2 * Math.cos(a)}
            y2={cy + r2 * Math.sin(a)}
            stroke={i < filled ? "var(--accent)" : "#eadfd2"}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}
