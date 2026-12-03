// Dated content of the client sites, shared by the kit (client-kit/src/lib/site.ts), the delivery check
// (scripts/lib/completeness.mjs) and the tests. Dates are calendar days « YYYY-MM-DD » (Brussels); the site is
// rebuilt on the days they change (src/lib/publish.ts, datedRebuildsDue), so the built pages need no script.

export const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Today as « YYYY-MM-DD » in Brussels. */
export const todayKey = (ms = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);

const textOf = (v: unknown) =>
  typeof v === 'string' ? v.trim() : v && typeof v === 'object' ? Object.values(v as Record<string, string>).some((s) => String(s || '').trim()) ? 'x' : '' : '';

/** A notice shows when it has a text and today is between `from` and `to`, both included (a missing date is open). */
export function noticeActive(notice: { text?: unknown; from?: string; to?: string } | undefined | null, today: string): boolean {
  if (!notice || !textOf(notice.text)) return false;
  if (DAY_KEY.test(notice.from || '') && today < notice.from!) return false;
  if (DAY_KEY.test(notice.to || '') && today > notice.to!) return false;
  return true;
}

/** Availability items dated before today are hidden; undated items always show. */
export function visibleAvailability<T extends { date?: string }>(items: T[] | undefined | null, today: string): T[] {
  return (items || []).filter((it) => !DAY_KEY.test(it?.date || '') || it.date! >= today);
}
