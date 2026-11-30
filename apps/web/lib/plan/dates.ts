// Calendar dates are "YYYY-MM-DD" strings with no time zone. Instants are
// converted to a profile-local date once, then only calendar arithmetic is used.

export function localDateIn(at: string | Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(
    typeof at === "string" ? new Date(at) : at,
  );
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const utc = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
};

export function addDays(date: string, n: number): string {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const isLocalDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && utc(s).toISOString().slice(0, 10) === s;

// "14 Dec 2026": unambiguous, never 14/12 or 12/14.
export const fmtDate = (d: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(utc(d));

export const fmtDateLong = (d: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(utc(d));

export const dayParts = (d: string) => ({
  day: String(utc(d).getUTCDate()),
  month: new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(utc(d)),
});
