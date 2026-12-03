// Generator (lot F): the delivery check of client sites and the complete first draft written by `init`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSite, deliverable, fichesOf, isLangObject, slugify, FILLER } from '../scripts/lib/completeness.mjs';
import { buildDraft, sectorOf } from '../scripts/content/index.mjs';
import { nb, splitSector } from '../scripts/content/util.mjs';
import { noticeActive, visibleAvailability } from '../shared/dated.ts';

const fr = (s: string, nl = `${s} (nl)`) => ({ fr: s, nl });
const sheet = (slug: string) => ({
  name: fr(`Service ${slug}`), desc: fr('Une phrase qui résume la prestation.'), slug: fr(slug, `${slug}-nl`),
  text: [fr('Premier paragraphe qui explique la prestation en détail.'), fr('Second paragraphe sur le déroulement et le prix.')],
  points: [fr('Point un'), fr('Point deux'), fr('Point trois')], image: 'hero', image_alt: fr('Photo de la prestation'),
});

/** A complete Opale site in French and Dutch: every test breaks one thing. */
function complete(): any {
  return {
    project_id: 'pr_test', plan: 'opale', theme: 'canopee', status: 'draft', languages: ['fr', 'nl'],
    pages: ['accueil', 'services', 'faq', 'contact'],
    colors: { accent: '#2f6b4f', accent2: '#79c2d4' },
    brand: { name: 'Atelier Test', phone: '+32 2 123 45 67', email: 'bonjour@atelier.example', address: 'Rue Haute 1, 1000 Bruxelles', company_number: 'BE 0123.456.789' },
    seo: { title: fr('Atelier Test'), description: fr('Ce que fait l\'atelier, où et pour qui.') },
    hero: { title: fr('Un titre fort'), text: fr('Deux phrases sur ce que le client gagne.'), image: 'hero', image_alt: fr('Vue de l\'atelier'), cta: { label: fr('Nous écrire'), href: 'page:contact' } },
    offer: { kind: 'services', title: fr('Services'), groups: [{ name: fr('Atelier'), items: [sheet('un'), sheet('deux'), sheet('trois'), { name: fr('Petit service'), price: '20 €' }] }] },
    faq: [1, 2, 3, 4, 5].map((n) => ({ q: fr(`Question ${n} ?`), a: fr(`Réponse ${n}.`) })),
    hours: { mon: '09:00-17:00', tue: '09:00-17:00', note: fr('Sur rendez-vous le samedi.') },
    contact: { form: true, text: fr('Écrivez-nous.') },
  };
}
const check = (s: any) => checkSite(s, { manifest: { hero: {} } });
const has = (list: string[], re: RegExp) => list.some((m) => re.test(m));

test('a complete site can be delivered', () => {
  const r = check(complete());
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.blockers, []);
  assert.ok(deliverable(r));
  assert.equal(fichesOf(complete()).length, 3);
});

test('a requested page without its content blocks the delivery', () => {
  const s = complete();
  s.pages.push('galerie', 'avis');
  s.faq = s.faq.slice(0, 4);
  const r = check(s);
  assert.ok(has(r.blockers, /Page Galerie/));
  assert.ok(has(r.blockers, /Page Avis/));
  assert.ok(has(r.blockers, /Page FAQ : au moins 5 questions/));
  assert.ok(!deliverable(r));
  const noContact = complete();
  noContact.pages = ['accueil', 'services', 'faq'];
  assert.ok(has(check(noContact).blockers, /page Contact manque/));
});

test('empty texts, TODO and filler text block the delivery', () => {
  const s = complete();
  s.hero.text = fr('');
  s.offer.groups[0].items[3].desc = fr('TODO: une ligne', 'Lorem ipsum dolor');
  s.faq[0].a = { fr: 'Réponse.', nl: '' };
  const r = check(s);
  assert.ok(has(r.blockers, /hero\.text/));
  assert.ok(has(r.blockers, /remplissage.*\(fr\).*items\.3\.desc/));
  assert.ok(has(r.blockers, /remplissage.*\(nl\).*items\.3\.desc/));
  assert.ok(has(r.blockers, /Texte vide \(nl\) : faq\.0\.a/));
  assert.ok(FILLER.test('[Nom de la ville]') && FILLER.test('texte à venir') && !FILLER.test('Atelier de menuiserie'));
});

test('texts still marked for translation block the delivery, in one line', () => {
  const s = complete();
  s.hero.title = { ...fr('Un titre', 'Un titre'), _todo_translate: true };
  s.faq[1].q = { ...fr('Question ?', 'Question ?'), _todo_translate: true };
  const r = check(s);
  const lines = r.blockers.filter((m) => /À traduire/.test(m));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /2 texte\(s\)/);
  assert.match(lines[0], /hero\.title/);
  assert.ok(isLangObject(s.hero.title));
});

test('service sheets: at least 3, each one complete, unique addresses', () => {
  const few = complete();
  few.offer.groups[0].items = few.offer.groups[0].items.slice(2);
  assert.ok(has(check(few).blockers, /1 fiche\(s\).*au moins 3/));

  const thin = complete();
  delete thin.offer.groups[0].items[0].points;
  thin.offer.groups[0].items[1].text = [fr('Un seul paragraphe.')];
  delete thin.offer.groups[0].items[2].image;
  const r = check(thin);
  assert.ok(has(r.blockers, /Fiche incomplète offer\.groups\.0\.items\.0 .*points/));
  assert.ok(has(r.blockers, /items\.1 .*text \(2 paragraphes/));
  assert.ok(has(r.blockers, /items\.2 .*image/));

  const twin = complete();
  twin.offer.groups[0].items[1].slug = fr('Un', 'un-nl');
  assert.ok(has(check(twin).errors, /« un » est déjà l'adresse d'une autre fiche/));
  assert.equal(slugify('Œufs & café crème'), 'ufs-cafe-creme');
});

test('the contact form must send somewhere (or be a demo)', () => {
  const s = complete();
  s.project_id = '';
  assert.ok(has(check(s).blockers, /formulaire de contact n'a pas d'action/));
  s.demo = true;
  assert.ok(!has(check(s).blockers, /formulaire/));
  s.demo = false;
  s.form_endpoint = 'https://formulaire.example/envoi';
  assert.ok(!has(check(s).blockers, /formulaire/));
  s.contact.form = false;
  s.form_endpoint = undefined;
  assert.ok(!has(check(s).blockers, /formulaire/));
});

test('a Diamant site keeps its mist intro', () => {
  const s = complete();
  s.plan = 'diamant';
  assert.ok(deliverable(check(s)));
  s.design = { mist: false };
  assert.ok(has(check(s).blockers, /Diamant sans entrée en brume/));
  s.design = {};
  s.colors = {};
  assert.ok(has(check(s).blockers, /colors\.accent/));
});

test('structure errors: theme, fonts, page cap, hours, missing photo', () => {
  const s = complete();
  s.theme = 'neon';
  s.design = { font: 'comic' };
  s.hours.wed = '9h-17h';
  s.plan = 'quartz';
  s.pages = ['accueil', 'services', 'faq', 'contact'];
  const r = checkSite(s, { manifest: {} });
  assert.ok(has(r.errors, /Thème inconnu/));
  assert.ok(has(r.errors, /4 pages pour la formule quartz/));
  assert.ok(has(r.errors, /Horaire wed/));
  assert.ok(has(r.errors, /Photo introuvable « hero »/));
  const closed = complete();
  closed.hours = { mon: '', note: fr('Fermé') };
  assert.ok(has(check(closed).blockers, /aucun jour ouvert/));
  const booking = complete();
  booking.hero.cta.href = 'booking';
  assert.ok(has(check(booking).blockers, /booking_url est vide/));
});

test('init picks the right library from what the client typed', () => {
  assert.equal(sectorOf('Salon de coiffure à Namur'), 'beaute');
  assert.equal(sectorOf('Institut de beauté'), 'beaute');
  assert.equal(sectorOf('Café-brunch'), 'cafe');
  assert.equal(sectorOf('Boulangerie artisanale'), 'cafe');
  assert.equal(sectorOf('Plombier chauffagiste'), 'artisan');
  assert.equal(sectorOf('Architecte d\'intérieur'), 'generique');
  assert.equal(sectorOf('', 'chene'), 'artisan');
  assert.deepEqual(splitSector('menuisier à woluwe-saint-lambert'), { trade: 'Menuisier', city: 'woluwe-saint-lambert' });
  assert.deepEqual(splitSector('Coiffure à domicile'), { trade: 'Coiffure à domicile', city: '' });
  assert.deepEqual(splitSector('Menuiserie sur mesure'), { trade: 'Menuiserie sur mesure', city: '' });
  assert.equal(nb('Prix : 14,50 € « bien » ! 30 min'), 'Prix : 14,50 € « bien » ! 30 min');
});

const ORDER = {
  id: 'pr_1', plan: 'diamant', theme: 'canopee', accent: '#2F6B4F', accent2: '#79c2d4', layout: { hero: 'center', shape: 'round', mood: 'vive' },
  sector: 'Menuisier à forest', pages: ['Services ou carte', 'À propos', 'Galerie', 'FAQ', 'Tarifs', 'Équipe', 'Actualités'],
  features: ['Réservation ou rendez-vous en ligne'], languages: ['Français', 'Nederlands'],
  client: { name: 'Anne Dupont', company: 'Chêne Clair', language: 'Français' },
};

test('init writes a complete draft: every page, its blocks, the configurator choices', () => {
  const { site, sector, photos, translate } = buildDraft(ORDER, { taskId: 't_1', today: '2026-12-01' });
  assert.equal(sector, 'artisan');
  assert.deepEqual(site.pages, ['accueil', 'services', 'a-propos', 'galerie', 'tarifs', 'equipe', 'actualites', 'faq', 'contact']);
  assert.deepEqual(site.languages, ['fr', 'nl']);
  assert.deepEqual(translate, ['nl']);
  assert.equal(site.colors.accent, '#2f6b4f');
  assert.equal(site.colors.accent2, '#79c2d4');
  assert.deepEqual(site.design, { hero: 'center', shape: 'round', mood: 'vive', scene: 'orbs' });
  assert.match(site.hero.kicker.fr, /Menuisier · Forest/);
  assert.match(site.hero.text.fr, /Chêne Clair/);
  assert.equal(site.hero.title.nl, site.hero.title.fr);
  assert.equal(site.hero.title._todo_translate, true);
  assert.ok(fichesOf(site).length >= 3);
  assert.ok(site.faq.length >= 5);
  assert.equal(site.team[0].name, 'Anne Dupont');
  assert.equal(site.ticker.length, 6);
  assert.ok(photos.some((p: any) => p.name === 'service-1') && photos.some((p: any) => p.name === 'galerie-6'));
  // nothing left to write by hand except the facts only the client knows
  const r = checkSite(site, {});
  assert.deepEqual(r.errors, []);
  assert.ok(!has(r.blockers, /remplissage|Texte vide|Fiche incomplète|Page Services|Page FAQ|Page À propos|Page Galerie|Page Équipe|Page Actualités|brume/));
});

test('once the client facts are in and the translation done, the draft is deliverable', () => {
  for (const sector of ['Café à Ixelles', 'Salon de coiffure', 'Institut de soins', 'Menuisier', 'Agence de voyages', 'Restaurant italien', 'Boulangerie', 'Jardinier paysagiste']) {
    const { site } = buildDraft({ ...ORDER, sector, plan: 'opale', languages: ['Français'], features: [] }, {});
    Object.assign(site.brand, { phone: '+32 2 123 45 67', email: 'contact@client.example' });
    Object.assign(site.hours, { mon: '09:00-18:00', tue: '09:00-18:00' });
    for (const it of site.prices?.items || []) if (!it.price) it.price = { fr: 'dès 50 €' };
    const r = checkSite(site, {});
    assert.deepEqual(r.errors, [], sector);
    assert.deepEqual(r.blockers, [], `${sector}: ${r.blockers.join(' | ')}`);
  }
});

test('init keeps Quartz simple and the shop for Diamant', () => {
  const { site } = buildDraft({ ...ORDER, plan: 'quartz', pages: ['Services ou carte', 'Boutique'], features: ['Boutique en ligne'], languages: ['Nederlands', 'Français'], client: { company: 'Maison Test', language: 'Nederlands' } }, {});
  assert.equal(site.design, undefined);
  assert.ok(!site.pages.includes('boutique'));
  assert.equal(site.ticker, undefined);
  assert.deepEqual(site.languages, ['nl', 'fr']);
  const diamant = buildDraft({ ...ORDER, features: ['Boutique en ligne'] }, {}).site;
  assert.ok(diamant.pages.includes('boutique'));
  assert.ok(has(checkSite(diamant, {}).blockers, /Page Boutique : aucun produit/));
});

test('the client kit keeps every three.js class the 3D layer and the mist intro use', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = (p: string) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');
  const kit = await read('client-kit/src/scripts/three-kit.ts');
  const exported = new Set((kit.match(/export \{([\s\S]*?)\}/)?.[1] ?? '').replace(/\/\/.*$/gm, '').split(',').map((s) => s.trim()).filter(Boolean));
  const mist = await read('shared/mist-intro.ts');
  const scene = await read('client-kit/src/scripts/scene.ts');
  const room = await readFile(new URL('../node_modules/three/examples/jsm/environments/RoomEnvironment.js', import.meta.url), 'utf8');
  const named = (src: string) => [...src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'three'/g)].flatMap((m) => m[1].split(',').map((s) => s.trim()).filter(Boolean));
  const used = new Set([...mist.matchAll(/\bT\.([A-Z][A-Za-z0-9]*)/g)].map((m) => m[1]).concat(named(scene), named(room)));
  const missing = [...used].filter((n) => !exported.has(n));
  assert.deepEqual(missing, [], `ajoutez-les à client-kit/src/scripts/three-kit.ts : ${missing.join(', ')}`);
});

test('a notice shows from its first to its last day, both included', () => {
  const n = { text: 'Fermé pour congés', from: '2026-12-20', to: '2026-12-27' };
  assert.equal(noticeActive(n, '2026-12-19'), false);
  assert.equal(noticeActive(n, '2026-12-20'), true);
  assert.equal(noticeActive(n, '2026-12-27'), true);
  assert.equal(noticeActive(n, '2026-12-28'), false);
  assert.equal(noticeActive({ text: 'Toujours' }, '2026-12-28'), true);
  assert.equal(noticeActive({ text: '' }, '2026-12-28'), false);
  assert.equal(noticeActive(undefined, '2026-12-28'), false);
});

test('past availability is hidden, undated items stay', () => {
  const items = [{ label: 'Hier', date: '2026-12-09' }, { label: 'Aujourd\'hui', date: '2026-12-10' }, { label: 'Sans date' }];
  assert.deepEqual(visibleAvailability(items, '2026-12-10').map((i: any) => i.label), ['Aujourd\'hui', 'Sans date']);
});

test('checkSite flags a notice ending before it starts and wrong places', () => {
  const s = complete();
  s.notice = { text: fr('Fermé'), from: '2026-12-20', to: '2026-12-10' };
  s.availability = { items: [{ label: fr('Atelier'), date: '2026-12-15', places: -1 }, { label: fr('Stage'), places: 2.5 }] };
  const r = check(s);
  assert.ok(has(r.errors, /notice.*avant/), r.errors.join(' | '));
  assert.ok(has(r.errors, /availability\.items\.0\.places/));
  assert.ok(has(r.errors, /availability\.items\.1\.places/));
});
