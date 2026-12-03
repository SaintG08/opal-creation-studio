import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateOrder, orderColumns, clientColumns, parseLayout, defaultLayout, normalizeHex, joinColors, splitColors,
  checkLogo, sniffLogo, svgIsSafe, inspectLogo, THEME_IDS, ALWAYS_PAGES, LAYOUT_DEFAULT, LOGO_MAX_BYTES, FIELD_STEP,
  type OrderData,
} from '../src/lib/order.ts';
import { PLANS, PAGE_OPTIONS, FEATURE_OPTIONS, LANG_OPTIONS, SUBSCRIPTIONS, DEADLINES } from '../src/lib/pricing.ts';

const SHOP = /boutique/i;
const extraPages = PAGE_OPTIONS.filter((p) => !ALWAYS_PAGES.includes(p) && !SHOP.test(p));

/** A complete, valid order; each test changes what it needs. */
const base = (o: Record<string, unknown> = {}) => ({
  plan: 'opale', theme: 'nacre', hero: 'center', shape: 'round', mood: 'vive',
  pages: [extraPages[0], extraPages[1]], features: [FEATURE_OPTIONS[0]], languages: ['Français', 'Nederlands'], lang: 'Nederlands',
  accent: '#3F7D5C', accent2: '#c9b8f2', colors: '  les tons de mon logo ',
  sector: ' Salon de coiffure à Ixelles ', objective: 'Remplir l\'agenda en semaine.\r\nMontrer nos réalisations.',
  deadline: DEADLINES[1], current_site: 'https://ancien.be', domain: 'https://www.Mon-Salon.be/accueil', inspiration: 'https://exemple.be',
  name: ' Anne  Dupont ', company: 'Atelier Anne', email: ' Anne@Exemple.BE ', phone: '+32 470 00 00 00', consent: 'on',
  ...o,
});
const data = (o: Record<string, unknown> = {}): OrderData => {
  const r = validateOrder(base(o));
  if (!r.ok) assert.fail(JSON.stringify(r.errors));
  return r.data;
};
const errorsOf = (o: Record<string, unknown>) => {
  const r = validateOrder(base(o));
  assert.equal(r.ok, false, 'expected errors');
  return r.ok ? [] : r.errors;
};

test('a complete order is cleaned', () => {
  const d = data();
  assert.equal(d.plan, 'opale');
  assert.equal(d.theme, 'nacre');
  assert.deepEqual(d.layout, { hero: 'center', shape: 'round', mood: 'vive' });
  assert.equal(d.accent, '#3f7d5c');
  assert.equal(d.accent2, '#c9b8f2');
  assert.equal(d.colorNote, 'les tons de mon logo');
  assert.equal(d.sector, 'Salon de coiffure à Ixelles');
  assert.equal(d.objective, 'Remplir l\'agenda en semaine.\nMontrer nos réalisations.');
  assert.equal(d.domain, 'mon-salon.be');
  assert.equal(d.name, 'Anne Dupont');
  assert.equal(d.email, 'anne@exemple.be');
  assert.equal(d.lang, 'Nederlands');
  assert.equal(d.deadline, DEADLINES[1]);
  assert.equal(d.billing, 'mois');
  assert.equal(d.logo, null);
});

test('Accueil and Contact are always included, in the order of the page list', () => {
  const d = data({ pages: [extraPages[1], 'Page inventée', extraPages[0], extraPages[0]] });
  for (const p of ALWAYS_PAGES) assert.ok(d.pages.includes(p), p);
  assert.deepEqual(d.pages, PAGE_OPTIONS.filter((p) => d.pages.includes(p)));
  assert.equal(d.pages.length, ALWAYS_PAGES.length + 2);
  assert.ok(!d.pages.includes('Page inventée'));
  assert.deepEqual(data({ pages: [] }).pages.filter((p) => !ALWAYS_PAGES.includes(p)), []);
});

test('pages are capped by the tier, Accueil and Contact counted', () => {
  const max = PLANS.quartz.maxPages;
  const fits = extraPages.slice(0, max - ALWAYS_PAGES.length);
  assert.equal(data({ plan: 'quartz', pages: fits }).pages.length, max);
  const e = errorsOf({ plan: 'quartz', pages: extraPages.slice(0, max) });
  assert.equal(e[0].field, 'pages');
  assert.equal(e[0].step, 4);
  assert.match(e[0].message, new RegExp(`${PLANS.quartz.maxPages} pages au maximum`));
  assert.ok(data({ plan: 'diamant', pages: extraPages }).pages.length <= PLANS.diamant.maxPages);
});

test('Quartz keeps the theme defaults; other tiers keep their choices, unknown values fall back', () => {
  assert.deepEqual(data({ plan: 'quartz', pages: [] }).layout, defaultLayout('nacre'));
  assert.deepEqual(data({ plan: 'diamant', hero: 'bleed', shape: 'square', mood: 'calme' }).layout, { hero: 'bleed', shape: 'square', mood: 'calme' });
  assert.deepEqual(data({ hero: 'zigzag', shape: '', mood: undefined }).layout, { ...defaultLayout('nacre') });
  assert.equal(defaultLayout('lumen').hero, 'split');
  assert.equal(defaultLayout('nacre').hero, 'bleed');
  assert.deepEqual(defaultLayout('inconnu'), LAYOUT_DEFAULT);
});

test('canopée is an accepted theme; unknown themes and tiers are refused', () => {
  assert.ok(THEME_IDS.includes('canopee'));
  assert.equal(data({ theme: 'canopee' }).theme, 'canopee');
  assert.deepEqual(errorsOf({ theme: 'neon' }).map((e) => [e.field, e.step]), [['theme', 2]]);
  assert.deepEqual(errorsOf({ plan: 'platine' }).map((e) => [e.field, e.step]), [['plan', 1]]);
});

test('the online shop is for Diamant only', () => {
  const shopFeature = FEATURE_OPTIONS.find((f) => SHOP.test(f));
  const shopPage = PAGE_OPTIONS.find((p) => SHOP.test(p));
  if (shopFeature) {
    assert.match(errorsOf({ plan: 'opale', features: [shopFeature] })[0].message, /Diamant/);
    assert.ok(data({ plan: 'diamant', features: [shopFeature] }).features.includes(shopFeature));
  }
  if (shopPage) assert.match(errorsOf({ plan: 'quartz', pages: [shopPage] })[0].message, /Diamant/);
  assert.ok(shopFeature || shopPage, 'the shop option exists somewhere');
});

test('languages: at least one, exchange language defaults to French', () => {
  assert.deepEqual(errorsOf({ languages: [] }).map((e) => e.field), ['languages']);
  assert.deepEqual(data({ languages: ['Klingon', 'English'] }).languages, ['English']);
  assert.equal(data({ lang: 'Klingon' }).lang, 'Français');
  assert.deepEqual(data({ languages: [...LANG_OPTIONS].reverse() }).languages, LANG_OPTIONS);
});

test('colours: #rrggbb, short form expanded, empty means the theme colour, the rest refused', () => {
  assert.equal(normalizeHex('#ABC'), '#aabbcc');
  assert.equal(normalizeHex(' #A1B2C3 '), '#a1b2c3');
  assert.equal(normalizeHex(''), null);
  assert.equal(normalizeHex(null), null);
  assert.equal(normalizeHex('red'), undefined);
  assert.equal(normalizeHex('#12345'), undefined);
  assert.equal(normalizeHex('#1234567'), undefined);
  assert.equal(data({ accent: '', accent2: '' }).accent, null);
  const e = errorsOf({ accent: 'url(javascript:x)', accent2: 'blue' });
  assert.deepEqual(e.map((x) => [x.field, x.step]), [['accent', 5], ['accent2', 5]]);
  assert.equal(joinColors('#3f7d5c', ' tons du logo '), '#3f7d5c · tons du logo');
  assert.equal(joinColors(null, 'beige et doré'), 'beige et doré');
  assert.equal(joinColors('#3f7d5c', ''), '#3f7d5c');
  assert.deepEqual(splitColors('#3F7D5C · tons du logo'), { accent: '#3f7d5c', note: 'tons du logo' });
  assert.deepEqual(splitColors('#3f7d5c'), { accent: '#3f7d5c', note: '' });
  assert.deepEqual(splitColors('beige et doré'), { accent: null, note: 'beige et doré' });
  assert.deepEqual(splitColors(null), { accent: null, note: '' });
});

test('required answers: errors carry their step and come in step order', () => {
  const e = errorsOf({ email: 'pas-une-adresse', name: ' ', sector: '', objective: '', consent: '', theme: 'x' });
  assert.deepEqual(e.map((x) => x.field), ['theme', 'sector', 'objective', 'name', 'email', 'consent']);
  assert.deepEqual(e.map((x) => x.step), [2, 6, 6, 7, 7, 7]);
  for (const x of e) assert.ok(x.message.length > 5);
  assert.equal(FIELD_STEP.logo, 5);
  // no punctuation glued to a normal space (French typography)
  for (const x of e) assert.doesNotMatch(x.message, / [:;?!]/);
});

test('consent accepts the usual checkbox values', () => {
  assert.equal(validateOrder(base({ consent: true })).ok, true);
  assert.equal(errorsOf({ consent: 'false' })[0].field, 'consent');
});

test('billing defaults to mois, an is kept, anything else is an error on step 1', () => {
  assert.equal(data({ billing: undefined }).billing, 'mois');
  assert.equal(data({ billing: '' }).billing, 'mois');
  assert.equal(data({ billing: 'an' }).billing, 'an');
  const e = errorsOf({ billing: 'year' });
  assert.equal(e[0].field, 'billing');
  assert.equal(e[0].step, 1);
  assert.equal(FIELD_STEP.billing, 1);
});

test('FormData works like a plain object, and an empty file input means no logo', () => {
  const f = new FormData();
  for (const [k, v] of Object.entries(base())) {
    if (Array.isArray(v)) for (const x of v) f.append(k, String(x));
    else if (v !== undefined) f.append(k, String(v));
  }
  f.append('logo', new File([], ''));
  const r = validateOrder(f);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.deepEqual(r.data, data());
    assert.equal(r.data.logo, null);
  }
  f.set('logo', new File([new Uint8Array(10)], 'logo.gif', { type: 'image/gif' }));
  const bad = validateOrder(f);
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.deepEqual(bad.errors.map((e) => [e.field, e.step]), [['logo', 5]]);
  f.set('logo', new File([new Uint8Array(10)], 'logo.png', { type: 'image/png' }));
  const good = validateOrder(f);
  assert.ok(good.ok && good.data.logo?.ext === 'png' && good.data.logo.size === 10);
});

test('logo: type and size from the browser', () => {
  assert.deepEqual(checkLogo({ name: 'logo.svg', type: 'image/svg+xml', size: 1200 }), { ok: true, type: 'image/svg+xml', ext: 'svg' });
  assert.deepEqual(checkLogo({ name: 'logo.JPG', type: '', size: 1200 }), { ok: true, type: 'image/jpeg', ext: 'jpg' });
  assert.equal(checkLogo({ name: 'logo.png', type: 'image/png', size: LOGO_MAX_BYTES }).ok, true);
  assert.equal(checkLogo({ name: 'logo.png', type: 'image/png', size: LOGO_MAX_BYTES + 1 }).ok, false);
  assert.equal(checkLogo({ name: 'logo.png', type: 'image/png', size: 0 }).ok, false);
  assert.equal(checkLogo({ name: 'logo.pdf', type: 'application/pdf', size: 10 }).ok, false);
  assert.equal(checkLogo({ name: 'logo.png', type: 'image/svg+xml', size: 10 }).ok, false);
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = new TextEncoder().encode('RIFF\u0000\u0000\u0000\u0000WEBPVP8 ');
const svg = (s: string) => new TextEncoder().encode(s);

test('logo: the real format is read from the bytes', () => {
  assert.equal(sniffLogo(PNG), 'image/png');
  assert.equal(sniffLogo(JPEG), 'image/jpeg');
  assert.equal(sniffLogo(WEBP), 'image/webp');
  assert.equal(sniffLogo(svg('﻿<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>')), 'image/svg+xml');
  assert.equal(sniffLogo(svg('<html><body>hello</body></html>')), null);
  assert.equal(sniffLogo(new Uint8Array([1, 2, 3])), null);
  assert.equal(svgIsSafe('<svg><path d="M0 0h10v10z" fill="#3f7d5c"/></svg>'), true);
  assert.equal(svgIsSafe('<svg><script>alert(1)</script></svg>'), false);
  assert.equal(svgIsSafe('<svg onload="alert(1)"></svg>'), false);
  assert.equal(svgIsSafe('<svg><a href="javascript:alert(1)"><text>x</text></a></svg>'), false);
  assert.equal(svgIsSafe('<svg><foreignObject><div/></foreignObject></svg>'), false);
  assert.equal(svgIsSafe('<!DOCTYPE svg [<!ENTITY x "y">]><svg/>'), false);
});

test('logo: full inspection of an uploaded file', async () => {
  assert.deepEqual(await inspectLogo(new File([PNG], 'logo.png', { type: 'image/png' })), { ok: true, type: 'image/png', ext: 'png' });
  assert.equal((await inspectLogo(new File([svg('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>')], 'l.svg', { type: 'image/svg+xml' }))).ok, true);
  // an HTML page renamed to .png
  assert.equal((await inspectLogo(new File([svg('<html>x</html>')], 'logo.png', { type: 'image/png' }))).ok, false);
  // a JPEG sent as PNG
  assert.equal((await inspectLogo(new File([JPEG], 'logo.png', { type: 'image/png' }))).ok, false);
  const evil = await inspectLogo(new File([svg('<svg><script>fetch("/x")</script></svg>')], 'logo.svg', { type: 'image/svg+xml' }));
  assert.equal(evil.ok, false);
  if (!evil.ok) assert.match(evil.error, /PNG/);
});

test('database columns: prices come from pricing.ts, never from the form', () => {
  const d = data({ site_price: 1, monthly_price: 1 });
  const c = orderColumns(d);
  assert.equal(c.site_price, PLANS.opale.site);
  assert.equal(c.monthly_price, SUBSCRIPTIONS.opale.monthly);
  assert.equal(c.billing, 'mois');
  assert.equal(c.sub_wanted, 1);
  assert.equal(c.colors, '#3f7d5c · les tons de mon logo');
  assert.equal(c.accent2, '#c9b8f2');
  assert.deepEqual(JSON.parse(c.layout), { hero: 'center', shape: 'round', mood: 'vive' });
  assert.deepEqual(JSON.parse(c.pages), d.pages);
  assert.equal(c.current_site, 'https://ancien.be');
  // the subscription is part of every order: the plan's monthly price, the chosen billing
  const yearly = orderColumns(data({ plan: 'diamant', billing: 'an', tranquillite: '' }));
  assert.equal(yearly.monthly_price, 15000);
  assert.equal(yearly.billing, 'an');
  assert.equal(yearly.sub_wanted, 1);
  assert.deepEqual(clientColumns(d), { email: 'anne@exemple.be', name: 'Anne Dupont', company: 'Atelier Anne', phone: '+32 470 00 00 00', lang: 'Nederlands' });
});

test('stored layout is read back safely', () => {
  assert.deepEqual(parseLayout('{"hero":"center","shape":"square","mood":"vive"}'), { hero: 'center', shape: 'square', mood: 'vive' });
  assert.deepEqual(parseLayout('{"hero":"x"}', 'nacre'), defaultLayout('nacre'));
  assert.deepEqual(parseLayout('pas du json', 'lumen'), defaultLayout('lumen'));
  assert.deepEqual(parseLayout(null), LAYOUT_DEFAULT);
});
