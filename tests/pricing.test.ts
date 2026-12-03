import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLANS, SUBSCRIPTIONS, BILLINGS, isBilling, selfSentence, subscriptionPrice, monthlyEquivalent, upgradeQuote, type PlanId,
} from '../src/lib/pricing.ts';

const plans = Object.keys(PLANS) as PlanId[];

test('subscription prices per plan', () => {
  assert.equal(subscriptionPrice('quartz', 'mois'), 4900);
  assert.equal(subscriptionPrice('opale', 'mois'), 9900);
  assert.equal(subscriptionPrice('diamant', 'mois'), 15000);
  assert.equal(subscriptionPrice('quartz', 'an'), 49000);
  assert.equal(subscriptionPrice('opale', 'an'), 99000);
  assert.equal(subscriptionPrice('diamant', 'an'), 150000);
});

test('yearly is two months free', () => {
  for (const p of plans) assert.equal(SUBSCRIPTIONS[p].yearly, SUBSCRIPTIONS[p].monthly * 10, p);
});

test('monthly equivalent of a yearly subscription', () => {
  assert.equal(monthlyEquivalent('diamant', 'an'), 12500);
  assert.equal(monthlyEquivalent('quartz', 'an'), 4083);
  assert.equal(monthlyEquivalent('opale', 'mois'), 9900);
});

test('Diamant includes one new page per quarter, the others none', () => {
  assert.equal(SUBSCRIPTIONS.diamant.newPagesPerQuarter, 1);
  assert.equal(SUBSCRIPTIONS.opale.newPagesPerQuarter, 0);
  assert.equal(SUBSCRIPTIONS.quartz.newPagesPerQuarter, 0);
  for (const p of plans) {
    assert.ok(SUBSCRIPTIONS[p].self.length > 0, `${p} self`);
    assert.ok(SUBSCRIPTIONS[p].studio.length > 0, `${p} studio`);
  }
});

test('upgrade quote is the difference of the site prices, upwards only', () => {
  assert.deepEqual(upgradeQuote('quartz', 'opale'), { site: 50000 });
  assert.deepEqual(upgradeQuote('opale', 'diamant'), { site: 70000 });
  assert.deepEqual(upgradeQuote('quartz', 'diamant'), { site: 120000 });
  assert.equal(upgradeQuote('diamant', 'opale'), null);
  assert.equal(upgradeQuote('opale', 'opale'), null);
});

test('billing values', () => {
  assert.deepEqual([...BILLINGS], ['mois', 'an']);
  assert.ok(isBilling('mois'));
  assert.ok(isBilling('an'));
  for (const v of ['year', '', null, undefined, 1]) assert.equal(isBilling(v), false, String(v));
});

test('the offers no longer promise an administration space the client does not get', () => {
  const all = plans.flatMap((p) => PLANS[p].features).join(' | ');
  assert.doesNotMatch(all, /administration/i);
});

test('the list of what the client edits reads as a sentence, acronyms kept', () => {
  assert.equal(selfSentence('quartz'), 'annonce, horaires, coordonnées');
  assert.match(selfSentence('diamant'), /, FAQ, avis, boutique$/);
});
