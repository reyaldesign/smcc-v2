"use client";

import { useEffect, useRef, useState } from "react";
import type { Client } from "@/lib/access";
import { NetIcon } from "./net-icons";

// A brand's picture, or its initials when it has none or the picture fails to load. Decorative: the name is always next to it.
export function Logo({ a, size, round }: { a: Pick<Client, "name" | "image">; size: number; round?: boolean }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  const shape = round ? "rounded-full" : "rounded-lg";
  if (!a.image || broken) {
    return (
      <span style={style} aria-hidden="true" className={`flex shrink-0 items-center justify-center ${shape} bg-[var(--gold)] text-xs font-extrabold text-[var(--brand)]`}>
        {a.name.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={a.image} alt="" style={style} referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`shrink-0 ${shape} bg-white object-cover`} />;
}

// Brand picker in the top bar, like Metricool's: a list with each brand's logo, name, connected networks and role.
// It has a search box because there are many brands. Tab moves through the list, Escape closes it and returns focus.
export default function Switcher({
  clients: accounts,
  current,
  action,
}: {
  clients: Client[];
  current?: number;
  action: (fd: FormData) => Promise<void>;
  variant?: "sidebar";
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const selected = accounts.find((a) => a.id === current) ?? accounts[0];

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const shown = accounts.filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div ref={box} className="relative w-full">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="client-picker"
        aria-label={`Change client. Current client: ${selected?.name ?? "none"}`}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 rounded-2xl bg-[var(--brand-2)] p-2 text-left hover:bg-[var(--brand-3)]"
      >
        {selected && <Logo a={selected} size={36} round />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-white">{selected?.name ?? "No client"}</span>
          <span className="block truncate text-xs text-white/60">{selected?.industry || selected?.networks.join(", ") || "Choose a client"}</span>
        </span>
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-white/70" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {/* Stays in the page when closed (just hidden): unmounting it on click would remove the button before its form submits. */}
      <div
        id="client-picker"
        role="group"
        aria-label="Choose a client"
        className={`${open ? "" : "hidden"} absolute left-0 z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] md:w-full overflow-hidden rounded-lg border border-[var(--line)] bg-white text-zinc-800 shadow-2xl`}
      >
        <div className="border-b border-[var(--line)] p-2">
          <input ref={search} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients" aria-label="Search clients" className="field" />
        </div>
        <form action={action} className="max-h-[60vh] overflow-y-auto">
          {shown.map((a) => (
            <button
              key={a.id}
              name="id"
              value={a.id}
              aria-current={a.id === selected?.id ? "true" : undefined}
              onClick={() => setOpen(false)}
              className={`flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-zinc-50 ${a.id === selected?.id ? "bg-zinc-100" : ""}`}
            >
              <Logo a={a} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block line-clamp-2 text-[14px] font-semibold leading-tight">{a.name}</span>
                <span className="mt-1 flex gap-1 text-zinc-800">
                  {a.networks.map((n) => (
                    <NetIcon key={n} network={n} className="h-[18px] w-[18px]" />
                  ))}
                  <span className="sr-only">Networks: {a.networks.join(", ") || "none"}</span>
                </span>
              </span>
            </button>
          ))}
          {shown.length === 0 && <p className="p-4 text-sm text-zinc-600">No client matches.</p>}
        </form>
      </div>
    </div>
  );
}
