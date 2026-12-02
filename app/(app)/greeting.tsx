"use client";

// The time of day is read in the visitor's own clock; the server's clock may be in another time zone.
// suppressHydrationWarning: the server's guess may differ from the browser's, and the browser's wins.
export default function Greeting({ name }: { name: string }) {
  const h = new Date().getHours();
  return (
    <h1 className="display text-3xl font-semibold tracking-tight md:text-4xl">
      <span suppressHydrationWarning>{h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}</span>, {name}
    </h1>
  );
}
