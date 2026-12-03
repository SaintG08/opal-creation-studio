import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SECTIONS, sectionsFor, LIMITS, readSection, buildChangeset, applyChanges, splitFast, translatablePaths, type Change,
} from '../src/lib/edits.ts';

const TODAY = '2026-12-10';
const site = (): any => ({
  plan: 'opale',
  languages: ['fr', 'nl'],
  brand: { name: 'Atelier', phone: '+32 2 123 45 67', email: 'atelier@test.example' },
  hero: { title: { fr: 'Bonjour', nl: 'Hallo' }, text: { fr: 'Texte', nl: 'Tekst' }, image: 'hero' },
  about: { title: 'À propos', text: [{ fr: 'Premier', nl: 'Eerste' }] },
  hours: { mon: '09:00-18:00', tue: '09:00-18:00', note: { fr: 'Sur rendez-vous', nl: 'Op afspraak' } },
  offer: { groups: [{ name: { fr: 'Coupes', nl: 'Knippen' }, items: [
    { name: { fr: 'Coupe', nl: 'Knip' }, price: '35 €', slug: { fr: 'coupe', nl: 'knip' }, points: ['a'] },
    { name: { fr: 'Brushing', nl: 'Brushing' }, price: '25 €', time: '30 min' },
  ] }] },
  gallery: { images: [{ src: 'salon', alt: { fr: 'Le salon', nl: 'Het salon' } }] },
});
const ok = (r: any): Change[] => { assert.equal(r.ok, true, JSON.stringify(r.errors)); return r.changes; };
const refused = (r: any, field: RegExp) => {
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e: any) => field.test(e.field)), JSON.stringify(r.errors));
};

test('sections by plan, fast sections', () => {
  assert.deepEqual(sectionsFor('quartz'), ['notice', 'hours', 'contact']);
  assert.deepEqual(sectionsFor('opale'), ['notice', 'hours', 'contact', 'availability', 'offer', 'news', 'photos', 'texts']);
  assert.equal(sectionsFor('diamant').length, 11);
  assert.deepEqual(Object.entries(SECTIONS).filter(([, s]) => s.fast).map(([k]) => k), ['notice', 'hours', 'availability']);
  assert.equal(LIMITS.items.gallery, 60);
});

test('quartz cannot edit offer', () => {
  refused(buildChangeset(site(), 'offer', readSection(site(), 'offer', 'fr'), 'quartz', 'fr', TODAY), /section/);
});

test('opale edits a price', () => {
  const v: any = readSection(site(), 'offer', 'fr');
  v.groups[0].items[1].price = '28 €';
  assert.deepEqual(ok(buildChangeset(site(), 'offer', v, 'opale', 'fr', TODAY)), [{ path: 'offer.groups.0.items.1.price', before: '25 €', after: '28 €' }]);
});

test('an unchanged form gives no change', () => {
  for (const s of sectionsFor('opale')) assert.deepEqual(ok(buildChangeset(site(), s, readSection(site(), s, 'fr'), 'opale', 'fr', TODAY)), [], s);
});

test('an item keeps the fields the form does not show (service sheet)', () => {
  const v: any = readSection(site(), 'offer', 'fr');
  v.groups[0].items.reverse();
  v.groups[0].items.push({ name: 'Couleur', price: '60 €' });
  const changes = ok(buildChangeset(site(), 'offer', v, 'opale', 'fr', TODAY));
  const items = applyChanges(site(), changes).offer.groups[0].items;
  assert.deepEqual(items[1].slug, { fr: 'coupe', nl: 'knip' });
  assert.deepEqual(items[1].points, ['a']);
  assert.deepEqual(items[2], { name: { fr: 'Couleur' }, price: '60 €' });
});

test('hours change has before and after', () => {
  const v: any = readSection(site(), 'hours', 'fr');
  v.mon = '10:00-18:00';
  assert.deepEqual(ok(buildChangeset(site(), 'hours', v, 'opale', 'fr', TODAY)), [{ path: 'hours.mon', before: '09:00-18:00', after: '10:00-18:00' }]);
  v.tue = '9h à 18h';
  refused(buildChangeset(site(), 'hours', v, 'opale', 'fr', TODAY), /^tue$/);
});

test('a text is written in the main language only', () => {
  const v: any = readSection(site(), 'texts', 'fr');
  assert.equal(v.hero_title, 'Bonjour');
  v.hero_title = 'Salut';
  assert.deepEqual(ok(buildChangeset(site(), 'texts', v, 'opale', 'fr', TODAY)), [{ path: 'hero.title.fr', before: 'Bonjour', after: 'Salut' }]);
});

test('HTML is refused', () => {
  const v: any = readSection(site(), 'texts', 'fr');
  v.hero_title = '<b>Bonjour</b>';
  refused(buildChangeset(site(), 'texts', v, 'opale', 'fr', TODAY), /hero_title/);
});

test('link must be https, phone and e-mail checked', () => {
  const v: any = readSection(site(), 'contact', 'fr');
  v.booking_url = 'http://reservations.test.example';
  refused(buildChangeset(site(), 'contact', v, 'quartz', 'fr', TODAY), /booking_url/);
  const w: any = readSection(site(), 'contact', 'fr');
  w.phone = 'appelez-nous';
  w.email = 'pas-un-email';
  const r: any = buildChangeset(site(), 'contact', w, 'quartz', 'fr', TODAY);
  refused(r, /phone/);
  refused(r, /email/);
});

test('non-Stripe buy_url refused', () => {
  const s = { ...site(), plan: 'diamant', shop: { items: [] } };
  const item = { name: 'Bougie', price: '20 €', buy_url: 'https://paypal.test.example/x' };
  refused(buildChangeset(s, 'shop', { items: [item] }, 'diamant', 'fr', TODAY), /items\.0\.buy_url/);
  ok(buildChangeset(s, 'shop', { items: [{ ...item, buy_url: 'https://buy.stripe.com/test_abc' }] }, 'diamant', 'fr', TODAY));
});

test('notice ending before it starts refused', () => {
  refused(buildChangeset(site(), 'notice', { text: 'Fermé', from: '2026-12-20', to: '2026-12-15', tone: 'fermeture' }, 'quartz', 'fr', TODAY), /^to$/);
});

test('notice ending yesterday refused', () => {
  refused(buildChangeset(site(), 'notice', { text: 'Fermé', from: '', to: '2026-12-09', tone: 'info' }, 'quartz', 'fr', TODAY), /^to$/);
});

test('a new notice: one change, its text to translate; an empty text removes it', () => {
  const changes = ok(buildChangeset(site(), 'notice', { text: 'Fermé lundi', from: '2026-12-14', to: '2026-12-14', tone: 'fermeture' }, 'quartz', 'fr', TODAY));
  assert.deepEqual(changes, [{ path: 'notice', before: undefined, after: { text: { fr: 'Fermé lundi' }, from: '2026-12-14', to: '2026-12-14', tone: 'fermeture' } }]);
  assert.deepEqual(translatablePaths(changes, 'fr'), ['notice.text']);
  const withNotice = applyChanges(site(), changes);
  const gone = ok(buildChangeset(withNotice, 'notice', { text: '', from: '', to: '', tone: 'info' }, 'quartz', 'fr', TODAY));
  assert.equal(applyChanges(withNotice, gone).notice, undefined);
});

test('availability places must be a whole number', () => {
  refused(buildChangeset(site(), 'availability', { title: '', items: [{ label: 'Atelier', date: '2026-12-20', places: -2 }] }, 'opale', 'fr', TODAY), /items\.0\.places/);
  ok(buildChangeset(site(), 'availability', { title: '', items: [{ label: 'Atelier', date: '2026-12-20', places: 4 }] }, 'opale', 'fr', TODAY));
});

test('61st gallery image refused', () => {
  const v: any = readSection(site(), 'photos', 'fr');
  v.gallery = Array.from({ length: 61 }, (_, i) => ({ src: `photo-${i}`, alt: 'Une photo' }));
  refused(buildChangeset(site(), 'photos', v, 'opale', 'fr', TODAY), /^gallery$/);
});

test('splitFast separates hours from hero text', () => {
  const changes: Change[] = [{ path: 'hours.mon', before: 'a', after: 'b' }, { path: 'hero.title.fr', before: 'a', after: 'b' }, { path: 'notice', before: undefined, after: {} }];
  const r = splitFast(changes);
  assert.deepEqual(r.fast.map((c) => c.path), ['hours.mon', 'notice']);
  assert.deepEqual(r.slow.map((c) => c.path), ['hero.title.fr']);
});

test('translatablePaths keeps hero.title, drops hours.mon and prices', () => {
  const changes: Change[] = [
    { path: 'hero.title.fr', before: 'a', after: 'b' },
    { path: 'hours.mon', before: 'a', after: 'b' },
    { path: 'hours.note.fr', before: 'a', after: 'b' },
    { path: 'offer.groups.0.items.1.price', before: '25 €', after: '28 €' },
  ];
  assert.deepEqual(translatablePaths(changes, 'fr'), ['hero.title']);
});

test('a reordered list only translates the texts that are new', () => {
  const v: any = readSection(site(), 'offer', 'fr');
  v.groups[0].items.reverse();
  v.groups[0].items.push({ name: 'Couleur', price: '60 €' });
  const changes = ok(buildChangeset(site(), 'offer', v, 'opale', 'fr', TODAY));
  assert.deepEqual(translatablePaths(changes, 'fr'), ['offer.groups.0.items.2.name']);
});

test('applyChanges does not mutate the input', () => {
  const s = site();
  const before = JSON.stringify(s);
  const out = applyChanges(s, [{ path: 'hours.mon', before: '09:00-18:00', after: '' }, { path: 'brand.instagram', before: undefined, after: 'https://instagram.com/atelier' }]);
  assert.equal(JSON.stringify(s), before);
  assert.equal(out.hours.mon, '');
  assert.equal(out.brand.instagram, 'https://instagram.com/atelier');
});
