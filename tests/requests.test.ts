import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quarterKey, pagesUsedThisQuarter, nextPlan, exportOpen, unpaidDays, EXPORT_DAYS } from '../src/lib/requests.ts';

const DAY = 86_400_000;

test('quarterKey uses the Brussels calendar', () => {
  assert.equal(quarterKey(Date.UTC(2026, 11, 31, 23, 30)), '2027-T1'); // 00:30 on 1 January in Brussels
  assert.equal(quarterKey(Date.UTC(2026, 11, 31, 22, 30)), '2026-T4');
  assert.equal(quarterKey(Date.UTC(2026, 3, 1, 10)), '2026-T2');
  assert.equal(quarterKey(Date.UTC(2026, 8, 30, 21, 59)), '2026-T3');
});

test('pagesUsedThisQuarter counts the « nouvelle_page » requests of the quarter only', () => {
  const t = (iso: string, scope: string | null, kind = 'modification') => ({ kind, scope, created_at: Date.parse(iso), title: 'x' });
  const tasks = [
    t('2026-10-05T10:00:00Z', 'nouvelle_page'),
    t('2026-12-20T10:00:00Z', 'nouvelle_page'),
    t('2026-09-20T10:00:00Z', 'nouvelle_page'),
    t('2026-11-02T10:00:00Z', 'hors_formule'),
    t('2026-11-03T10:00:00Z', null),
    t('2026-11-04T10:00:00Z', 'nouvelle_page', 'info'),
  ];
  assert.equal(pagesUsedThisQuarter(tasks, Date.parse('2026-12-03T12:00:00Z')), 2);
  assert.equal(pagesUsedThisQuarter(tasks, Date.parse('2026-08-01T12:00:00Z')), 1);
  assert.equal(pagesUsedThisQuarter([], Date.now()), 0);
});

test('nextPlan: one step up, none above Diamant', () => {
  assert.equal(nextPlan('quartz'), 'opale');
  assert.equal(nextPlan('opale'), 'diamant');
  assert.equal(nextPlan('diamant'), null);
  assert.equal(nextPlan('inconnu'), null);
});

test('exportOpen: from the cancellation until 90 days after the end', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  assert.equal(EXPORT_DAYS, 90);
  assert.equal(exportOpen({ sub_status: 'actif', sub_ended_at: null }, now), false);
  assert.equal(exportOpen({ sub_status: 'resiliation_prevue', sub_ended_at: null }, now), true);
  assert.equal(exportOpen({ sub_status: 'resilie', sub_ended_at: now - 89 * DAY }, now), true);
  assert.equal(exportOpen({ sub_status: 'resilie', sub_ended_at: now - 91 * DAY }, now), false);
  assert.equal(exportOpen({ sub_status: 'resilie', sub_ended_at: null }, now), true);
  assert.equal(exportOpen({ sub_status: 'impaye', sub_ended_at: null }, now), false);
});

test('unpaidDays: whole days since the first failed payment, null when paid', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  assert.equal(unpaidDays({ sub_status: 'impaye', sub_unpaid_at: now - 15 * DAY - 3600_000 }, now), 15);
  assert.equal(unpaidDays({ sub_status: 'impaye', sub_unpaid_at: null }, now), null);
  assert.equal(unpaidDays({ sub_status: 'actif', sub_unpaid_at: now - 20 * DAY }, now), null);
});

test('an upgrade payment is part of the site: counted as paid, listed in the schedule', async () => {
  const { purchaseTotals, purchaseSchedule } = await import('../src/pages/dashboard/_site.ts');
  const p = { site_price: 99000 + 50000 };
  const pays = [
    { id: 'a', kind: 'acompte', amount: 49500, status: 'paye' },
    { id: 's', kind: 'solde', amount: 49500, status: 'paye' },
    { id: 'u', kind: 'upgrade', amount: 50000, status: 'paye', plan_to: 'diamant' },
    { id: 'm', kind: 'abonnement', amount: 9900, status: 'paye' },
  ];
  const t = purchaseTotals(p, pays);
  assert.equal(t.left, 0);
  assert.equal(t.pct, 100);
  const rows = purchaseSchedule(p, pays);
  const up = rows.find((r) => r.key === 'u');
  assert.ok(up);
  assert.equal(up!.label, 'Passage en Diamant');
  assert.equal(up!.state, 'paye');
  // a pending upgrade is to pay, an abandoned one is not listed
  const pending = purchaseSchedule(p, [...pays.slice(0, 2), { id: 'v', kind: 'upgrade', amount: 50000, status: 'en_attente', plan_to: 'diamant' }, { id: 'w', kind: 'upgrade', amount: 1, status: 'annule', plan_to: 'opale' }]);
  assert.deepEqual(pending.filter((r) => r.key === 'v' || r.key === 'w').map((r) => r.state), ['en_attente']);
});
