import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  monthKey, shiftMonth, lastMonths, monthStart, monthLabel, addMonths, nextPeriodEnd,
  oneTimeTotals, recurringTotals, subscriptionRate, monthlySeries, tierBreakdown,
  subscriptionRateSeries, subscriptionInterval, deliveredAtOf, monthlyPriceOf, recurringMonthlyOf, isActiveSub, financeOverview,
  type PaymentRow, type ProjectRow,
} from '../src/lib/finance.ts';
import { SUBSCRIPTIONS, PLANS } from '../src/lib/pricing.ts';

// a fixed "now": 15 November 2026, 12:00 in Brussels (11:00 UTC)
const NOW = Date.UTC(2026, 10, 15, 11, 0, 0);
const at = (y: number, m: number, d = 10, h = 12) => Date.UTC(y, m - 1, d, h);

test('month keys follow the Brussels calendar, not UTC', () => {
  assert.equal(monthKey(NOW), '2026-11');
  // 31 Oct 2026 23:30 UTC is already 1 Nov 00:30 in Brussels (UTC+1 in winter)
  assert.equal(monthKey(Date.UTC(2026, 9, 31, 23, 30)), '2026-11');
  assert.equal(monthKey(Date.UTC(2026, 9, 31, 23, 30), 'UTC'), '2026-10');
  // 30 Jun 22:30 UTC is 1 Jul 00:30 in Brussels (UTC+2 in summer)
  assert.equal(monthKey(Date.UTC(2026, 5, 30, 22, 30)), '2026-07');
});

test('month arithmetic and labels', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-11', 2), '2027-01');
  assert.equal(shiftMonth('2026-11', -24), '2024-11');
  assert.deepEqual(lastMonths(3, NOW), ['2026-09', '2026-10', '2026-11']);
  assert.equal(lastMonths(24, NOW).length, 24);
  assert.equal(lastMonths(24, NOW)[0], '2024-12');
  assert.deepEqual(lastMonths(0, NOW), ['2026-11']);
  assert.deepEqual(monthLabel('2026-02'), { label: 'févr.', longLabel: 'février 2026', year: 2026 });
  // midnight of 1 Nov in Brussels = 31 Oct 23:00 UTC
  assert.equal(monthStart(NOW), Date.UTC(2026, 9, 31, 23, 0));
  // midnight of 1 Jul in Brussels = 30 Jun 22:00 UTC
  assert.equal(monthStart(Date.UTC(2026, 6, 15)), Date.UTC(2026, 5, 30, 22, 0));
});

test('monthly periods: anniversaries, end of month clamped', () => {
  assert.equal(addMonths(Date.UTC(2026, 0, 31), 1), Date.UTC(2026, 1, 28));
  assert.equal(addMonths(Date.UTC(2028, 0, 31), 1), Date.UTC(2028, 1, 29));
  assert.equal(addMonths(Date.UTC(2026, 10, 15), 2), Date.UTC(2027, 0, 15));
  // started 3 Sep: the period running on 15 Nov ends on 3 Dec
  assert.equal(nextPeriodEnd(Date.UTC(2026, 8, 3, 9), NOW), Date.UTC(2026, 11, 3, 9));
  // started today a bit earlier: ends in a month
  assert.equal(nextPeriodEnd(NOW - 1000, NOW), addMonths(NOW - 1000, 1));
  // unknown start: one month from now
  assert.equal(nextPeriodEnd(null, NOW), addMonths(NOW, 1));
});

const payments: PaymentRow[] = [
  { project_id: 'a', kind: 'acompte', amount: 24500, status: 'paye', paid_at: at(2026, 11, 2) },
  { project_id: 'a', kind: 'solde', amount: 24500, status: 'en_attente', created_at: at(2026, 11, 12) },
  { project_id: 'b', kind: 'acompte', amount: 49500, status: 'paye', paid_at: at(2026, 10, 5) },
  { project_id: 'b', kind: 'solde', amount: 49500, status: 'paye', paid_at: at(2026, 10, 28) },
  { project_id: 'b', kind: 'abonnement', amount: 10000, status: 'paye', paid_at: at(2026, 10, 29) },
  { project_id: 'b', kind: 'abonnement', amount: 10000, status: 'paye', paid_at: at(2026, 11, 14) },
  { project_id: 'c', kind: 'acompte', amount: 84500, status: 'paye', paid_at: at(2025, 6, 1) },
  { project_id: 'c', kind: 'solde', amount: 84500, status: 'paye', paid_at: at(2025, 7, 1) },
  { project_id: 'c', kind: 'correction', amount: 6000, status: 'paye', paid_at: at(2025, 7, 2) },
  { project_id: 'c', kind: 'abonnement', amount: 12000, status: 'paye', paid_at: at(2026, 11, 1) },
  { project_id: 'd', kind: 'acompte', amount: 24500, status: 'annule', created_at: at(2026, 11, 3) },
];

const projects: ProjectRow[] = [
  { id: 'a', plan: 'quartz', status: 'final_valide', site_price: 49000, sub_status: null, created_at: at(2026, 10, 20) },
  { id: 'b', plan: 'opale', status: 'livre', site_price: 99000, monthly_price: 10000, sub_status: 'actif',
    delivered_at: at(2026, 10, 28), sub_started_at: at(2026, 10, 29), created_at: at(2026, 9, 1) },
  { id: 'c', plan: 'diamant', status: 'livre', site_price: 169000, monthly_price: 12000, sub_status: 'resiliation_prevue',
    delivered_at: at(2025, 7, 1), sub_started_at: at(2025, 7, 1), created_at: at(2025, 5, 1) },
  { id: 'e', plan: 'opale', status: 'livre', site_price: 99000, monthly_price: 0, sub_status: 'resilie',
    delivered_at: at(2026, 3, 1), sub_started_at: at(2026, 3, 2), sub_ended_at: at(2026, 9, 20), created_at: at(2026, 1, 1) },
  { id: 'f', plan: 'quartz', status: 'livre', site_price: 49000, sub_status: 'aucun', delivered_at: at(2026, 8, 1), created_at: at(2026, 6, 1) },
  { id: 'g', plan: 'diamant', status: 'brouillon', site_price: 169000, created_at: at(2026, 11, 14) },
  { id: 'h', plan: 'opale', status: 'livre', site_price: 99000, monthly_price: null, sub_status: 'impaye',
    delivered_at: at(2026, 5, 1), sub_started_at: at(2026, 5, 2), updated_at: at(2026, 11, 3), created_at: at(2026, 3, 1) },
];

test('one-time totals: collected, this month, last month, pending', () => {
  const t = oneTimeTotals(payments, NOW);
  assert.equal(t.paid, 24500 + 49500 + 49500 + 84500 + 84500 + 6000);
  assert.equal(t.paidCount, 6);
  assert.equal(t.thisMonth, 24500);
  assert.equal(t.lastMonth, 49500 + 49500);
  assert.equal(t.pending, 24500);
  assert.equal(t.pendingCount, 1);
});

test('one-time totals ignore subscriptions and cancelled payments, and survive bad rows', () => {
  const t = oneTimeTotals([
    { kind: 'abonnement', amount: 10000, status: 'paye', paid_at: NOW },
    { kind: 'acompte', amount: 5000, status: 'annule', created_at: NOW },
    { kind: 'acompte', amount: null, status: 'paye', paid_at: NOW },
    { kind: 'solde', amount: 1000, status: 'paye', paid_at: null, created_at: NOW },
  ], NOW);
  assert.deepEqual(t, { paid: 1000, paidCount: 2, thisMonth: 1000, lastMonth: 0, pending: 0, pendingCount: 0 });
});

test("recurring: MRR from each project price, fallback to the plan's subscription", () => {
  assert.equal(monthlyPriceOf({ monthly_price: 12000 }), 12000);
  assert.equal(monthlyPriceOf({ monthly_price: 0 }), SUBSCRIPTIONS.opale.monthly);
  assert.equal(monthlyPriceOf({ monthly_price: null, plan: 'quartz' }), SUBSCRIPTIONS.quartz.monthly);
  assert.equal(monthlyPriceOf({ monthly_price: null, plan: 'inconnu' }), SUBSCRIPTIONS.opale.monthly);
  const r = recurringTotals(projects, payments, NOW);
  // b (100 €) + c (120 €, cancelling but still paid for); h is unpaid, e is cancelled
  assert.equal(r.mrr, 10000 + 12000);
  assert.equal(r.arr, (10000 + 12000) * 12);
  assert.equal(r.active, 2);
  assert.equal(r.cancelling, 1);
  assert.equal(r.unpaid, 1);
  assert.equal(r.collected, 10000 + 10000 + 12000);
  assert.equal(r.collectedThisMonth, 10000 + 12000);
  assert.ok(isActiveSub('resiliation_prevue') && isActiveSub('actif') && !isActiveSub('impaye') && !isActiveSub(null));
});

test('active subscription rate = active subscribers / delivered sites', () => {
  assert.deepEqual(subscriptionRate(projects), { active: 2, delivered: 5, rate: 2 / 5 });
  assert.deepEqual(subscriptionRate([]), { active: 0, delivered: 0, rate: null });
  // a subscription on a project that is not online does not count
  assert.deepEqual(subscriptionRate([{ id: 'x', status: 'mise_en_ligne', sub_status: 'actif' }]), { active: 0, delivered: 0, rate: null });
});

test('monthly series: one-time vs subscriptions per month, oldest first', () => {
  const s = monthlySeries(payments, 6, NOW);
  assert.equal(s.length, 6);
  assert.deepEqual(s.map((p) => p.month), ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
  const oct = s[4];
  assert.equal(oct.oneTime, 99000);
  assert.equal(oct.recurring, 10000);
  assert.equal(oct.total, 109000);
  assert.equal(oct.label, 'oct.');
  assert.equal(oct.longLabel, 'octobre 2026');
  const nov = s[5];
  assert.equal(nov.oneTime, 24500);
  assert.equal(nov.recurring, 22000);
  assert.equal(s[0].total, 0);
  // 24 months reach back to the 2025 payments
  const long = monthlySeries(payments, 24, NOW);
  assert.equal(long.find((p) => p.month === '2025-07')?.oneTime, 84500 + 6000);
  // totals of the series match the totals of the period
  assert.equal(long.reduce((n, p) => n + p.oneTime, 0), oneTimeTotals(payments, NOW).paid);
});

test('tier breakdown: revenue and projects for Quartz, Opale, Diamant', () => {
  const t = tierBreakdown(projects, payments);
  assert.deepEqual(t.map((x) => x.plan), ['quartz', 'opale', 'diamant']);
  assert.deepEqual(t.map((x) => x.name), [PLANS.quartz.name, PLANS.opale.name, PLANS.diamant.name]);
  const [q, o, d] = t;
  assert.equal(q.revenue, 24500);
  assert.equal(q.count, 2);
  assert.equal(q.delivered, 1);
  assert.equal(o.revenue, 99000);
  assert.equal(o.recurring, 20000);
  assert.equal(o.count, 3);
  assert.equal(d.revenue, 84500 * 2 + 6000);
  assert.equal(d.recurring, 12000);
  // the unconfirmed Diamant draft is not counted
  assert.equal(d.count, 1);
  const total = 24500 + 99000 + 175000;
  assert.ok(Math.abs(q.share - 24500 / total) < 1e-9);
  assert.ok(Math.abs(t.reduce((s, x) => s + x.share, 0) - 1) < 1e-9);
  assert.deepEqual(tierBreakdown([], []).map((x) => x.share), [0, 0, 0]);
});

test('delivery date and subscription interval, with fallbacks for older rows', () => {
  assert.equal(deliveredAtOf({ id: 'x', status: 'livre', delivered_at: 5 }), 5);
  assert.equal(deliveredAtOf({ id: 'x', status: 'livre', sub_started_at: 900, updated_at: 700 }), 700);
  assert.equal(deliveredAtOf({ id: 'x', status: 'livre', created_at: 10 }), 10);
  assert.equal(deliveredAtOf({ id: 'x', status: 'final_pret', delivered_at: 5 }), null);
  assert.deepEqual(subscriptionInterval({ id: 'x', status: 'livre', sub_status: 'actif', sub_started_at: 100 }, NOW), { start: 100, end: null });
  assert.deepEqual(subscriptionInterval({ id: 'x', status: 'livre', sub_status: 'resilie', sub_started_at: 100, sub_ended_at: 400 }, NOW), { start: 100, end: 400 });
  assert.deepEqual(subscriptionInterval({ id: 'x', status: 'livre', sub_status: 'impaye', sub_started_at: 100, updated_at: 300 }, NOW), { start: 100, end: 300 });
  assert.equal(subscriptionInterval({ id: 'x', status: 'livre', sub_status: 'aucun' }, NOW), null);
});

test('subscription rate series: subscribers and delivered sites at the end of each month', () => {
  const s = subscriptionRateSeries(projects, 12, NOW);
  assert.equal(s.length, 12);
  const by = Object.fromEntries(s.map((p) => [p.month, p]));
  // Dec 2025: only c is online, subscribed
  assert.deepEqual([by['2025-12'].delivered, by['2025-12'].active, by['2025-12'].rate], [1, 1, 1]);
  // Mar 2026: e goes online and subscribes
  assert.deepEqual([by['2026-03'].delivered, by['2026-03'].active], [2, 2]);
  // Aug 2026: c, e, h subscribed; f online without subscription
  assert.deepEqual([by['2026-08'].delivered, by['2026-08'].active], [4, 3]);
  assert.equal(by['2026-08'].mrr, 12000 + monthlyPriceOf(projects.find((p) => p.id === 'e')!) + monthlyPriceOf(projects.find((p) => p.id === 'h')!));
  // Sep 2026: e has ended
  assert.deepEqual([by['2026-09'].delivered, by['2026-09'].active], [4, 2]);
  // Oct 2026: b goes online and subscribes
  assert.deepEqual([by['2026-10'].delivered, by['2026-10'].active], [5, 3]);
  // Nov 2026 (now): h's payment failed, so it matches the current snapshot
  const last = s[s.length - 1];
  assert.equal(last.month, '2026-11');
  const snap = subscriptionRate(projects);
  assert.deepEqual([last.delivered, last.active, last.rate], [snap.delivered, snap.active, snap.rate]);
  assert.equal(last.mrr, recurringTotals(projects, payments, NOW).mrr);
  // before any delivery the rate is null, not 0
  assert.equal(subscriptionRateSeries(projects, 24, NOW)[0].rate, null);
});

test('overview bundles the three blocks', () => {
  const o = financeOverview(projects, payments, NOW);
  assert.equal(o.oneTime.thisMonth, 24500);
  assert.equal(o.recurring.mrr, 22000);
  assert.equal(o.rate.delivered, 5);
});

test('yearly subscriptions count for a twelfth of ten months in MRR', () => {
  assert.equal(recurringMonthlyOf({ monthly_price: 15000, billing: 'an' }), 12500);
  assert.equal(recurringMonthlyOf({ monthly_price: 4900, billing: 'mois' }), 4900);
  assert.equal(recurringMonthlyOf({ monthly_price: null, plan: 'diamant', billing: 'an' }), 12500);
  // an older price saved on the project still wins over today's grid
  assert.equal(recurringMonthlyOf({ monthly_price: 14900, plan: 'opale' }), 14900);
  const two: ProjectRow[] = [
    { id: 'y', plan: 'diamant', billing: 'an', monthly_price: 15000, sub_status: 'actif', status: 'livre' },
    { id: 'm', plan: 'quartz', billing: 'mois', monthly_price: 4900, sub_status: 'actif', status: 'livre' },
  ];
  const r = recurringTotals(two, [], NOW);
  assert.equal(r.mrr, 12500 + 4900);
  assert.equal(r.arr, r.mrr * 12);
});

test('a yearly subscription renews twelve months after its start', () => {
  const start = Date.UTC(2026, 0, 15, 12);
  const now = Date.UTC(2026, 5, 1, 12);
  assert.equal(new Date(nextPeriodEnd(start, now, 12)).toISOString().slice(0, 10), '2027-01-15');
  assert.equal(new Date(nextPeriodEnd(start, now)).toISOString().slice(0, 10), '2026-06-15');
});
