// The rules around the studio's requests and the end of a subscription (spec §8.5, §9, §3):
// the Diamant quota of one new page per calendar quarter (studio time zone), the plan one step up,
// the 90 days the client can still download their site, how long a subscription has been unpaid.
// Pure functions, tested in tests/requests.test.ts. Imports carry .ts so `node --test` loads them.
import { isPlan, type PlanId } from './pricing.ts';

const TZ = 'Europe/Brussels';
const DAY = 86_400_000;
export const EXPORT_DAYS = 90;
/** From this many unpaid days, the founder is told to take the site offline (§3). */
export const UNPAID_OFFLINE_DAYS = 14;

/** « 2026-T4 »: the calendar quarter of a moment, in Brussels. */
export function quarterKey(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: 'numeric' }).formatToParts(new Date(ms));
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  return `${year}-T${Math.floor((month - 1) / 3) + 1}`;
}

/** The new pages (requests the studio marked « nouvelle_page ») of the current quarter. */
export function pagesUsedThisQuarter(
  tasks: { kind: string; scope?: string | null; created_at: number; title: string }[], nowMs: number,
): number {
  const q = quarterKey(nowMs);
  return tasks.filter((t) => t.kind === 'modification' && t.scope === 'nouvelle_page' && quarterKey(t.created_at) === q).length;
}

const ORDER: PlanId[] = ['quartz', 'opale', 'diamant'];
/** The plan one step up; null above Diamant (« sur devis »). */
export function nextPlan(plan: string): PlanId | null {
  if (!isPlan(plan)) return null;
  return ORDER[ORDER.indexOf(plan) + 1] ?? null;
}

/** « Télécharger mon site »: from the cancellation, and for 90 days after the end. */
export function exportOpen(p: { sub_status?: string | null; sub_ended_at?: number | null }, nowMs: number): boolean {
  if (p.sub_status === 'resiliation_prevue') return true;
  if (p.sub_status !== 'resilie') return false;
  return p.sub_ended_at == null || nowMs - p.sub_ended_at <= EXPORT_DAYS * DAY;
}

/** Whole days since the first failed payment of a subscription still unpaid; null otherwise. */
export function unpaidDays(p: { sub_status?: string | null; sub_unpaid_at?: number | null }, nowMs: number): number | null {
  if (p.sub_status !== 'impaye' || p.sub_unpaid_at == null) return null;
  return Math.max(0, Math.floor((nowMs - p.sub_unpaid_at) / DAY));
}
