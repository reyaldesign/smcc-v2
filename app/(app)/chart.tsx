"use client";

import { useState } from "react";
import { exact, fmt } from "@/lib/fmt";

type Layer = { name?: string; values: (number | null)[]; kind: "line" | "bar"; color: string };

const W = 700, H = 190, L = 46, R = 10, T = 10, B = 24;
const AXIS = "#6b6880"; // 5.3:1 on white, so axis text passes AA

const nums = (v: (number | null)[]) => v.filter((x): x is number => x !== null);
const dayLong = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// Words for screen readers: what the chart shows, in numbers, since the picture itself is not readable.
function describe(label: string, days: string[], layers: Layer[]) {
  const parts = layers
    .filter((l) => l.name)
    .map((l) => {
      const v = nums(l.values);
      if (!v.length) return `${l.name}: no data`;
      return l.kind === "line"
        ? `${l.name} went from ${fmt(v[0])} to ${fmt(v[v.length - 1])}, high ${fmt(Math.max(...v))}, low ${fmt(Math.min(...v))}`
        : `${l.name} total ${fmt(v.reduce((a, b) => a + b, 0))} on ${v.length} days`;
    });
  return `${label}, ${days[0]} to ${days[days.length - 1]}. ${parts.join(". ")}`;
}

// SVG in Metricool's style: pale grid, lines with dots, soft bars. Point at a day to see its exact numbers.
// All line layers share one axis (shown on the left), zoomed to the data so small changes show.
// Bar layers share a hidden axis of their own that starts at zero.
export default function Chart({ days, layers, label }: { days: string[]; layers: Layer[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = days.length;
  const x = (i: number) => L + (n === 1 ? (W - L - R) / 2 : (i / (n - 1)) * (W - L - R));
  const y = (v: number, lo: number, hi: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);

  const lines = layers.filter((l) => l.kind === "line");
  const bars = layers.filter((l) => l.kind === "bar");
  const all = lines.flatMap((l) => nums(l.values));
  let lo = all.length ? Math.min(...all) : 0;
  let hi = all.length ? Math.max(...all) : 1;
  if (lo === hi) {
    lo = lo - 1;
    hi = hi + 1;
  }
  // Whole-number counts get whole-number ticks, so the axis never repeats a label like 1.02K.
  if (all.length && all.every(Number.isInteger)) {
    lo = Math.floor(lo);
    hi = lo + Math.max(4, Math.ceil((hi - lo) / 4) * 4);
  }
  const ticks = [0, 1, 2, 3, 4].map((i) => lo + ((hi - lo) * i) / 4);
  const short = ticks.map((t) => fmt(Math.round(t * 10) / 10));
  const tickText = (i: number) => (new Set(short).size === short.length ? short[i] : exact(Math.round(ticks[i] * 10) / 10));
  const barMax = Math.max(1, ...bars.flatMap((b) => b.values.map((v) => v ?? 0)));
  const slot = (W - L - R) / Math.max(1, n);
  const barW = Math.max(3, Math.min(14, (slot * 0.7) / Math.max(1, bars.length)));

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((vx - L) / (W - L - R)) * (n - 1)))));
  };
  const named = layers.filter((l) => l.name);
  const left = hover === null ? 0 : (x(hover) / W) * 100;

  return (
    <div className="relative" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)} style={{ touchAction: "pan-y" }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={describe(label, days, layers)}>
        {(lines.length ? ticks : [0, 0.5, 1].map((f) => f * barMax)).map((t, i) => {
          const yy = lines.length ? y(t, lo, hi) : y(t, 0, barMax);
          return (
            <g key={i} aria-hidden="true">
              <line x1={L} x2={W - R} y1={yy} y2={yy} stroke="#eef0f4" />
              {lines.length > 0 && (
                <text x={L - 8} y={yy + 3} textAnchor="end" fontSize="10" fill={AXIS}>
                  {tickText(i)}
                </text>
              )}
            </g>
          );
        })}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#c9ccd6" strokeDasharray="3 3" aria-hidden="true" />}
        {bars.map((l, k) => {
          const dx = (k - (bars.length - 1) / 2) * barW;
          return l.values.map((v, i) =>
            v ? (
              <rect
                key={`${k}-${i}`}
                x={x(i) + dx - barW / 2}
                y={y(v, 0, barMax)}
                width={barW}
                height={H - B - y(v, 0, barMax)}
                fill={l.color}
                rx="1.5"
                opacity={hover === null || hover === i ? 0.9 : 0.55}
              />
            ) : null,
          );
        })}
        {lines.map((l, k) => (
          <g key={k}>
            <polyline
              fill="none"
              stroke={l.color}
              strokeWidth="1.6"
              strokeLinejoin="round"
              points={l.values.flatMap((v, i) => (v === null ? [] : [`${x(i)},${y(v, lo, hi)}`])).join(" ")}
            />
            {l.values.map((v, i) =>
              v === null ? null : (
                <circle key={i} cx={x(i)} cy={y(v, lo, hi)} r={hover === i ? 4.5 : 2.2} fill={hover === i ? l.color : "#fff"} stroke={l.color} strokeWidth="1.4" />
              ),
            )}
          </g>
        ))}
        {[0, Math.floor((n - 1) / 2), n - 1].map((i) => (
          <text key={i} x={x(i)} y={H - 7} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="10" fill={AXIS} aria-hidden="true">
            {new Date(days[i] + "T00:00:00Z").toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })}
          </text>
        ))}
      </svg>
      {hover !== null && named.length > 0 && (
        <div
          aria-hidden="true"
          className="no-print pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: `${left}%`, transform: left > 60 ? "translateX(calc(-100% - 10px))" : "translateX(10px)" }}
        >
          <div className="mb-1 font-bold text-zinc-800">{dayLong(days[hover])}</div>
          {named.map((l) => {
            const v = l.values[hover];
            return (
              <div key={l.name} className="flex items-center gap-2 text-zinc-600">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: l.color }} />
                <span className="flex-1">{l.name}</span>
                <b className="tabular-nums text-zinc-900">{v === null ? "-" : exact(v)}</b>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Donut with a legend, like Metricool's "Types" and "Views" cards. Point at a slice or a legend row for the exact number.
export function Donut({ items, label }: { items: { label: string; value: number; color: string }[]; label: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = items.reduce((a, b) => a + b.value, 0);
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  const r = 52, c = 2 * Math.PI * r;
  const active = items.find((i) => i.label === hover);
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center justify-center gap-6 py-2">
      <div className="relative">
        <svg viewBox="0 0 140 140" className="h-36 w-36" role="img" aria-label={`${label}: ${items.map((i) => `${i.label} ${pct(i.value)}%`).join(", ") || "no data"}`}>
          <g transform="rotate(-90 70 70)">
            {total === 0 ? (
              <circle cx="70" cy="70" r={r} fill="none" stroke="#eef0f4" strokeWidth="20" />
            ) : (
              items.map((it) => {
                const len = (it.value / total) * c;
                const seg = (
                  <circle
                    key={it.label}
                    cx="70"
                    cy="70"
                    r={r}
                    fill="none"
                    stroke={it.color}
                    strokeWidth={hover === it.label ? 24 : 20}
                    strokeDasharray={`${len} ${c - len}`}
                    strokeDashoffset={-offset}
                    onPointerEnter={() => setHover(it.label)}
                    onPointerLeave={() => setHover(null)}
                  />
                );
                offset += len;
                return seg;
              })
            )}
          </g>
        </svg>
        {active && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <b className="text-base tabular-nums text-zinc-900">{exact(active.value)}</b>
            <span className="text-[14px] capitalize text-zinc-600">{active.label}</span>
          </div>
        )}
      </div>
      <ul className="space-y-1.5 text-xs text-zinc-600">
        {items.map((it) => (
          <li key={it.label} className="flex items-center gap-2" onPointerEnter={() => setHover(it.label)} onPointerLeave={() => setHover(null)}>
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} aria-hidden="true" />
            <span className="capitalize">{it.label}</span>
            <span className="text-zinc-500">{pct(it.value)}%</span>
            <span className="sr-only">{exact(it.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
