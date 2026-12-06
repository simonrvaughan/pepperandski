/** Date helpers for the holiday, in French local time (Europe/Paris). */

/** Today's date in Paris as YYYY-MM-DD. */
export function parisToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export type HolidayPhase = { kind: 'before'; days: number } | { kind: 'during'; day: number; of: number } | { kind: 'after' };

export function holidayPhase(arrive: string, depart: string, today = parisToday()): HolidayPhase {
  const until = daysBetween(today, arrive);
  if (until > 0) return { kind: 'before', days: until };
  if (daysBetween(today, depart) >= 0) return { kind: 'during', day: 1 - until, of: daysBetween(arrive, depart) + 1 };
  return { kind: 'after' };
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
}
