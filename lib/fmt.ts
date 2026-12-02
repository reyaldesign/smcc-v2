const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });
const full = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

// Short form for tiles and tables: 1.2K, 3.4M.
export const fmt = (n: number | null) => (n === null ? "-" : compact.format(n));
// The exact number, for chart hover boxes: 1,018.
export const exact = (n: number) => full.format(n);
