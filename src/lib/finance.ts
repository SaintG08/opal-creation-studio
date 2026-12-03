// Studio finances: every figure of the admin (overview and /admin/finances) is computed here.
// Pure functions: the pages run the queries, pass the rows and "now", then only display.
// Amounts are in cents, dates in epoch ms, months are keys "YYYY-MM" in the studio's time zone.
// Tested in tests/finance.test.ts. The .ts extension lets `node --test` load this file without Astro.
import { PLANS, SUBSCRIPTIONS, isPlan, type PlanId } from './pricing.ts';

export const STUDIO_TZ = 'Europe/Brussels';

export interface PaymentRow {
  project_id?: string | null;
  /** acompte | solde | correction (one-time) or abonnement (Tranquillité) */
  kind: string;
  amount: number | null;
  /** paye | en_attente */
  status: string;
  created_at?: number | null;
  paid_at?: number | null;
}

export interface ProjectRow {
  id: string;
  plan?: string | null;
  status?: string | null;
  site_price?: number | null;
  monthly_price?: number | null;
  /** mois | an: how the subscription is billed */
  billing?: string | null;
  sub_status?: string | null;
  sub_started_at?: number | null;
  sub_ended_at?: number | null;
  delivered_at?: number | null;
  created_at?: number | null;
  updated_at?: number | null;
}

/** Tranquillité counts as active while it is paid for, including when a cancellation is planned at the end of the period. */
export const ACTIVE_SUB_STATUSES = ['actif', 'resiliation_prevue'] as const;
export const isActiveSub = (status: string | null | undefined) => status === 'actif' || status === 'resiliation_prevue';
export const isOneTime = (kind: string | null | undefined) => kind !== 'abonnement';
const isPaid = (p: PaymentRow) => p.status === 'paye';
const cents = (v: number | null | undefined) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
const paidAt = (p: PaymentRow) => p.paid_at ?? p.created_at ?? null;

// ---------- months ----------

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Calendar parts of an instant in a time zone (falls back to UTC when the zone is unknown). */
export function zonedParts(ms: number, timeZone = STUDIO_TZ) {
  try {
    const o: Record<string, number> = {};
    for (const p of formatter(timeZone).formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value);
    return { year: o.year, month: o.month, day: o.day, hour: o.hour, minute: o.minute, second: o.second };
  } catch {
    const d = new Date(ms);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
  }
}

/** "YYYY-MM" of an instant, in the studio's time zone by default. */
export function monthKey(ms: number, timeZone = STUDIO_TZ): string {
  const z = zonedParts(ms, timeZone);
  return `${z.year}-${String(z.month).padStart(2, '0')}`;
}

/** The month key `delta` months before (negative) or after (positive) `key`. */
export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const i = y * 12 + (m - 1) + delta;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** The last `n` month keys, oldest first, ending with the month of `nowMs`. */
export function lastMonths(n: number, nowMs: number, timeZone = STUDIO_TZ): string[] {
  const count = Math.max(1, Math.min(120, Math.floor(Number(n) || 1)));
  const end = monthKey(nowMs, timeZone);
  return Array.from({ length: count }, (_, i) => shiftMonth(end, i - count + 1));
}

/** Midnight of the 1st of the month of `nowMs`, in the time zone, as epoch ms. */
export function monthStart(nowMs: number, timeZone = STUDIO_TZ): number {
  const z = zonedParts(nowMs, timeZone);
  const utcMidnight = Date.UTC(z.year, z.month - 1, 1);
  const o = zonedParts(utcMidnight, timeZone);
  const offset = Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - utcMidnight;
  return utcMidnight - offset;
}

const MONTH_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTH_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Labels of a month key: short "nov.", long "novembre 2026", and the year. */
export function monthLabel(key: string) {
  const [year, m] = key.split('-').map(Number);
  return { label: MONTH_SHORT[m - 1] ?? key, longLabel: `${MONTH_LONG[m - 1] ?? key} ${year}`, year };
}

/** `ms` plus `n` calendar months (UTC), the day kept or clamped to the month's last day (31 Jan + 1 = 28/29 Feb). */
export function addMonths(ms: number, n: number): number {
  const d = new Date(ms);
  const day = d.getUTCDate();
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return t.getTime();
}

/** End of the monthly period running at `nowMs` for a subscription started at `startMs` (the next anniversary). */
export function nextPeriodEnd(startMs: number | null | undefined, nowMs: number, months = 1): number {
  const start = Number(startMs) || nowMs;
  if (start > nowMs) return addMonths(start, months);
  let k = 1;
  while (addMonths(start, k * months) <= nowMs && k < 1200) k++;
  return addMonths(start, k * months);
}

// ---------- one-time sales ----------

export interface OneTimeTotals {
  /** cash collected for websites (deposits, balances, extra corrections), all time */
  paid: number;
  paidCount: number;
  /** collected since the 1st of the current month */
  thisMonth: number;
  /** collected during the previous month, to show a trend */
  lastMonth: number;
  /** payments asked and not paid yet */
  pending: number;
  pendingCount: number;
}

export function oneTimeTotals(payments: readonly PaymentRow[], nowMs: number, timeZone = STUDIO_TZ): OneTimeTotals {
  const cur = monthKey(nowMs, timeZone);
  const prev = shiftMonth(cur, -1);
  const out: OneTimeTotals = { paid: 0, paidCount: 0, thisMonth: 0, lastMonth: 0, pending: 0, pendingCount: 0 };
  for (const p of payments) {
    if (!isOneTime(p.kind)) continue;
    const a = cents(p.amount);
    if (isPaid(p)) {
      out.paid += a;
      out.paidCount++;
      const at = paidAt(p);
      if (at != null) {
        const k = monthKey(at, timeZone);
        if (k === cur) out.thisMonth += a;
        else if (k === prev) out.lastMonth += a;
      }
    } else if (p.status === 'en_attente') {
      out.pending += a;
      out.pendingCount++;
    }
  }
  return out;
}

// ---------- Tranquillité (recurring) ----------

const planOf = (p: Pick<ProjectRow, 'plan'>): PlanId => (p.plan && isPlan(p.plan) ? p.plan : 'opale');

/** The project's monthly price: the one saved at order time, or today's price of its plan (Opale when unknown). */
export const monthlyPriceOf = (p: Pick<ProjectRow, 'monthly_price' | 'plan'>) =>
  cents(p.monthly_price) > 0 ? cents(p.monthly_price) : SUBSCRIPTIONS[planOf(p)].monthly;

/** What the subscription brings per month: a yearly one is 10 months paid over 12, so a twelfth of ten months. */
export const recurringMonthlyOf = (p: Pick<ProjectRow, 'monthly_price' | 'plan' | 'billing'>) =>
  p.billing === 'an' ? Math.round((monthlyPriceOf(p) * 10) / 12) : monthlyPriceOf(p);

export interface RecurringTotals {
  /** monthly recurring revenue of the active subscriptions */
  mrr: number;
  /** annual run rate (MRR x 12) */
  arr: number;
  /** subscriptions paid for now (cancellation planned included) */
  active: number;
  /** active but stopping at the end of the period */
  cancelling: number;
  /** last payment failed (not counted in MRR) */
  unpaid: number;
  /** cash collected by subscriptions, all time */
  collected: number;
  /** collected since the 1st of the current month */
  collectedThisMonth: number;
}

export function recurringTotals(projects: readonly ProjectRow[], payments: readonly PaymentRow[], nowMs: number,
  timeZone = STUDIO_TZ): RecurringTotals {
  const cur = monthKey(nowMs, timeZone);
  const out: RecurringTotals = { mrr: 0, arr: 0, active: 0, cancelling: 0, unpaid: 0, collected: 0, collectedThisMonth: 0 };
  for (const p of projects) {
    if (isActiveSub(p.sub_status)) {
      out.active++;
      out.mrr += recurringMonthlyOf(p);
      if (p.sub_status === 'resiliation_prevue') out.cancelling++;
    } else if (p.sub_status === 'impaye') out.unpaid++;
  }
  out.arr = out.mrr * 12;
  for (const p of payments) {
    if (p.kind !== 'abonnement' || !isPaid(p)) continue;
    const a = cents(p.amount);
    out.collected += a;
    const at = paidAt(p);
    if (at != null && monthKey(at, timeZone) === cur) out.collectedThisMonth += a;
  }
  return out;
}

export interface SubscriptionRate {
  /** delivered sites with an active Tranquillité */
  active: number;
  /** sites online (status livre) */
  delivered: number;
  /** active / delivered, from 0 to 1; null while no site is delivered */
  rate: number | null;
}

/** Active subscription rate now: subscribers among the delivered sites. */
export function subscriptionRate(projects: readonly ProjectRow[]): SubscriptionRate {
  let delivered = 0;
  let active = 0;
  for (const p of projects) {
    if (p.status !== 'livre') continue;
    delivered++;
    if (isActiveSub(p.sub_status)) active++;
  }
  return { active, delivered, rate: delivered ? active / delivered : null };
}

// ---------- series for the charts ----------

export interface MonthPoint {
  month: string; label: string; longLabel: string; year: number;
  /** one-time sales collected that month */
  oneTime: number;
  /** subscription payments collected that month */
  recurring: number;
  total: number;
}

/** Cash collected per month over the last `months` months (oldest first): one-time sales and subscriptions. */
export function monthlySeries(payments: readonly PaymentRow[], months: number, nowMs: number, timeZone = STUDIO_TZ): MonthPoint[] {
  const keys = lastMonths(months, nowMs, timeZone);
  const index = new Map(keys.map((k, i) => [k, i]));
  const points: MonthPoint[] = keys.map((k) => ({ month: k, ...monthLabel(k), oneTime: 0, recurring: 0, total: 0 }));
  for (const p of payments) {
    if (!isPaid(p)) continue;
    const at = paidAt(p);
    if (at == null) continue;
    const i = index.get(monthKey(at, timeZone));
    if (i === undefined) continue;
    const a = cents(p.amount);
    if (isOneTime(p.kind)) points[i].oneTime += a;
    else points[i].recurring += a;
    points[i].total += a;
  }
  return points;
}

export interface TierPoint {
  plan: 'quartz' | 'opale' | 'diamant'; name: string;
  /** one-time sales collected for projects of this tier */
  revenue: number;
  /** subscription cash collected for projects of this tier */
  recurring: number;
  /** confirmed orders of this tier (unconfirmed drafts left out) */
  count: number;
  /** sites of this tier online */
  delivered: number;
  /** share of all one-time revenue, 0..1 */
  share: number;
}

/** Revenue and number of projects per tier, in the order Quartz, Opale, Diamant. */
export function tierBreakdown(projects: readonly ProjectRow[], payments: readonly PaymentRow[]): TierPoint[] {
  const plans = Object.keys(PLANS) as TierPoint['plan'][];
  const planOf = new Map(projects.map((p) => [p.id, String(p.plan || '')]));
  const rows = new Map(plans.map((id) => [id, { plan: id, name: PLANS[id].name, revenue: 0, recurring: 0, count: 0, delivered: 0, share: 0 } as TierPoint]));
  for (const p of projects) {
    const r = rows.get(p.plan as TierPoint['plan']);
    if (!r || p.status === 'brouillon') continue;
    r.count++;
    if (p.status === 'livre') r.delivered++;
  }
  let total = 0;
  for (const pay of payments) {
    if (!isPaid(pay) || !pay.project_id) continue;
    const r = rows.get(planOf.get(pay.project_id) as TierPoint['plan']);
    if (!r) continue;
    const a = cents(pay.amount);
    if (isOneTime(pay.kind)) { r.revenue += a; total += a; } else r.recurring += a;
  }
  const out = [...rows.values()];
  for (const r of out) r.share = total ? r.revenue / total : 0;
  return out;
}

/** When the project went online: the saved date, or for older rows the earliest trace after delivery. */
export function deliveredAtOf(p: ProjectRow): number | null {
  if (p.status !== 'livre') return null;
  if (p.delivered_at) return p.delivered_at;
  const traces = [p.sub_started_at, p.updated_at].filter((v): v is number => typeof v === 'number' && v > 0);
  return traces.length ? Math.min(...traces) : (p.created_at ?? null);
}

/** The period during which the project's subscription was paid for, or null if it never started. */
export function subscriptionInterval(p: ProjectRow, nowMs: number): { start: number; end: number | null } | null {
  const active = isActiveSub(p.sub_status);
  const start = p.sub_started_at ?? (active ? deliveredAtOf(p) ?? p.created_at ?? null : null);
  if (start == null) return null;
  if (active) return { start, end: null };
  return { start, end: p.sub_ended_at ?? p.updated_at ?? nowMs };
}

export interface RatePoint {
  month: string; label: string; longLabel: string; year: number;
  /** delivered sites with Tranquillité active at the end of the month */
  active: number;
  /** sites online at the end of the month */
  delivered: number;
  /** active / delivered (0..1), null while no site was online */
  rate: number | null;
  /** monthly recurring revenue at the end of the month */
  mrr: number;
}

/** Active subscription rate (and MRR) at the end of each of the last `months` months, oldest first. */
export function subscriptionRateSeries(projects: readonly ProjectRow[], months: number, nowMs: number,
  timeZone = STUDIO_TZ): RatePoint[] {
  const keys = lastMonths(months, nowMs, timeZone);
  const prepared = projects.map((p) => {
    const d = deliveredAtOf(p);
    const s = subscriptionInterval(p, nowMs);
    return {
      delivered: d == null ? null : monthKey(d, timeZone),
      start: s ? monthKey(s.start, timeZone) : null,
      end: s && s.end != null ? monthKey(s.end, timeZone) : null,
      price: recurringMonthlyOf(p),
    };
  });
  return keys.map((k) => {
    let delivered = 0;
    let active = 0;
    let mrr = 0;
    for (const p of prepared) {
      const isDelivered = p.delivered != null && p.delivered <= k;
      // active at the end of month k: started in or before k, not ended by the end of k
      const isActive = p.start != null && p.start <= k && (p.end == null || p.end > k);
      if (isDelivered) delivered++;
      if (isActive) mrr += p.price;
      if (isActive && isDelivered) active++;
    }
    return { month: k, ...monthLabel(k), active, delivered, rate: delivered ? active / delivered : null, mrr };
  });
}

/** Everything the overview needs in one call. */
export function financeOverview(projects: readonly ProjectRow[], payments: readonly PaymentRow[], nowMs: number, timeZone = STUDIO_TZ) {
  return {
    oneTime: oneTimeTotals(payments, nowMs, timeZone),
    recurring: recurringTotals(projects, payments, nowMs, timeZone),
    rate: subscriptionRate(projects),
  };
}
