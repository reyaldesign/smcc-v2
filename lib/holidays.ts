// US holidays and social media occasions for one year, as { "YYYY-MM-DD": name }.
// Computed from the usual rules (for example "third Monday of January"), so there is nothing to keep up to date.
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

// The nth (1-based) given weekday (0 = Sunday) of a month. n = -1 means the last one.
function nth(y: number, m: number, weekday: number, n: number) {
  if (n > 0) {
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  }
  const last = new Date(Date.UTC(y, m, 0));
  return last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7);
}

// Western Easter Sunday (Meeus/Jones/Butcher algorithm).
function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, month, day);
}

export function holidays(y: number): Record<string, string> {
  const thanksgiving = nth(y, 11, 4, 4);
  return {
    [iso(y, 1, 1)]: "New Year's Day",
    [iso(y, 1, nth(y, 1, 1, 3))]: "Martin Luther King Jr. Day",
    [iso(y, 2, 14)]: "Valentine's Day",
    [iso(y, 2, nth(y, 2, 1, 3))]: "Presidents Day",
    [iso(y, 3, 17)]: "St. Patrick's Day",
    [easter(y)]: "Easter",
    [iso(y, 5, 5)]: "Cinco de Mayo",
    [iso(y, 5, nth(y, 5, 0, 2))]: "Mother's Day",
    [iso(y, 5, nth(y, 5, 1, -1))]: "Memorial Day",
    [iso(y, 6, nth(y, 6, 0, 3))]: "Father's Day",
    [iso(y, 6, 19)]: "Juneteenth",
    [iso(y, 7, 4)]: "Independence Day",
    [iso(y, 9, nth(y, 9, 1, 1))]: "Labor Day",
    [iso(y, 9, 16)]: "Mexican Independence Day",
    [iso(y, 10, 31)]: "Halloween",
    [iso(y, 11, 11)]: "Veterans Day",
    [iso(y, 11, thanksgiving)]: "Thanksgiving",
    [iso(y, 11, thanksgiving + 1)]: "Black Friday",
    [iso(y, 12, 24)]: "Christmas Eve",
    [iso(y, 12, 25)]: "Christmas Day",
    [iso(y, 12, 31)]: "New Year's Eve",
  };
}
