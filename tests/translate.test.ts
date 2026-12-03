import { test } from 'node:test';
import assert from 'node:assert/strict';
import { M2M_LANG, devTranslator, translateInto, aiTranslator, type Translator } from '../src/lib/translate.ts';

const site = () => ({
  languages: ['fr', 'nl', 'en'],
  hero: { title: { fr: 'Bonjour', nl: 'oud', en: 'old' }, text: 'Texte simple' },
  hours: { mon: '09:00-18:00' },
  offer: { groups: [{ items: [{ name: { fr: 'Coupe' }, price: '35 €' }] }] },
});

test('workers AI language names', () => {
  assert.deepEqual(M2M_LANG, { fr: 'french', nl: 'dutch', en: 'english', es: 'spanish', pt: 'portuguese', it: 'italian' });
});

test('fills every other language from the main one', async () => {
  const s = site();
  const r = await translateInto(s, ['hero.title', 'offer.groups.0.items.0.name'], 'fr', ['fr', 'nl', 'en'], devTranslator);
  assert.equal(r.failed, false);
  assert.deepEqual(r.site.hero.title, { fr: 'Bonjour', nl: '[nl] Bonjour', en: '[en] Bonjour' });
  assert.deepEqual(r.site.offer.groups[0].items[0].name, { fr: 'Coupe', nl: '[nl] Coupe', en: '[en] Coupe' });
  // the input is not changed
  assert.deepEqual(s.hero.title, { fr: 'Bonjour', nl: 'oud', en: 'old' });
});

test('a plain string becomes a language object', async () => {
  const r = await translateInto(site(), ['hero.text'], 'fr', ['fr', 'nl', 'en'], devTranslator);
  assert.deepEqual(r.site.hero.text, { fr: 'Texte simple', nl: '[nl] Texte simple', en: '[en] Texte simple' });
});

test('paths the caller does not list are left untouched (hours, prices)', async () => {
  const r = await translateInto(site(), ['hero.title'], 'fr', ['fr', 'nl', 'en'], devTranslator);
  assert.deepEqual(r.site.hours, { mon: '09:00-18:00' });
  assert.equal(r.site.offer.groups[0].items[0].price, '35 €');
});

test('when the translator fails, the main text is copied and the failure reported', async () => {
  const broken: Translator = async () => { throw new Error('AI down'); };
  const r = await translateInto(site(), ['hero.title'], 'fr', ['fr', 'nl', 'en'], broken);
  assert.equal(r.failed, true);
  assert.deepEqual(r.site.hero.title, { fr: 'Bonjour', nl: 'Bonjour', en: 'Bonjour' });
});

test('an empty main text empties the other languages, a missing path is ignored', async () => {
  const s = site();
  s.hero.title.fr = '';
  const r = await translateInto(s, ['hero.title', 'nothing.here'], 'fr', ['fr', 'nl'], devTranslator);
  assert.deepEqual(r.site.hero.title, { fr: '', nl: '', en: 'old' });
  assert.equal(r.failed, false);
});

test('no AI binding, no translator', () => {
  assert.equal(aiTranslator({} as any), null);
});

test('the AI translator calls m2m100 with language names', async () => {
  const calls: any[] = [];
  const tr = aiTranslator({ AI: { run: async (model: string, input: any) => { calls.push([model, input]); return { translated_text: 'Hallo' }; } } } as any)!;
  assert.equal(await tr('Bonjour', 'fr', 'nl'), 'Hallo');
  assert.deepEqual(calls, [['@cf/meta/m2m100-1.2b', { text: 'Bonjour', source_lang: 'french', target_lang: 'dutch' }]]);
});
