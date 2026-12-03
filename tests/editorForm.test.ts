import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formValues, rowKey } from '../src/lib/editorForm.ts';

const entries = (pairs: [string, string][]) => pairs;

test('fields become nested values, rows become lists in page order, ref becomes a number', () => {
  const v = formValues(entries([
    ['project', 'pr_x'], ['section', 'offer'], ['version', '3'],
    ['groups.r0.keep', '1'],
    ['groups.r0.items.rb.ref', '1'], ['groups.r0.items.rb.name', 'Brushing'], ['groups.r0.items.rb.price', '25 €'],
    ['groups.r0.items.ra.ref', '0'], ['groups.r0.items.ra.name', 'Coupe'],
    ['prices.r0.name', 'Forfait'],
  ]), null);
  assert.deepEqual(v, {
    groups: [{ keep: '1', items: [{ ref: 1, name: 'Brushing', price: '25 €' }, { ref: 0, name: 'Coupe' }] }],
    prices: [{ name: 'Forfait' }],
  });
});

test('a row left empty is dropped, a list of texts keeps its order', () => {
  const v = formValues(entries([
    ['items.r0.ref', '0'], ['items.r0.q', 'Q1'], ['items.r0.a', 'A1'],
    ['items.rnew.q', ''], ['items.rnew.a', ''],
    ['about_text.r0', 'Premier'], ['about_text.r1', 'Second'],
  ]), null);
  assert.deepEqual(v, { items: [{ ref: 0, q: 'Q1', a: 'A1' }], about_text: ['Premier', 'Second'] });
});

test('intents: remove a row, move a row up', () => {
  const base: [string, string][] = [
    ['items.r0.ref', '0'], ['items.r0.label', 'A'],
    ['items.r1.ref', '1'], ['items.r1.label', 'B'],
    ['items.r2.ref', '2'], ['items.r2.label', 'C'],
  ];
  assert.deepEqual((formValues(base, 'remove:items.r1') as any).items.map((i: any) => i.label), ['A', 'C']);
  assert.deepEqual((formValues(base, 'up:items.r2') as any).items.map((i: any) => i.label), ['A', 'C', 'B']);
  assert.deepEqual((formValues(base, 'up:items.r0') as any).items.map((i: any) => i.label), ['A', 'B', 'C']);
  assert.deepEqual((formValues(base, 'remove:nothing.r9') as any).items.length, 3);
});

test('unknown or odd field names are ignored', () => {
  assert.deepEqual(formValues(entries([['__proto__.x', '1'], ['a..b', '1'], ['Text', 'x'], ['text', 'ok']]), null), { text: 'ok' });
});

test('row keys', () => {
  assert.equal(rowKey(3), 'r3');
  assert.match(rowKey(), /^rn[a-z0-9]+$/);
});
