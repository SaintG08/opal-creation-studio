// Complete first draft of a client site (clients/<slug>/site.json) from the configurator answers.
// Pure: no file or network access, so it can be tested. scripts/client-site.mjs `init` calls it.
//
// Every requested page receives all its blocks, written in French from the sector library
// (café/restaurant, beauté, artisan, or générique) and personalised with the company, the town and
// the answers. Other languages receive a copy of the French marked "_todo_translate": true, which
// `check --strict` refuses until the translation is done. Facts only the client knows (prices,
// hours, phone, real reviews, products) are left empty on purpose: the check lists them.
import { nb, context } from './util.mjs';
import cafe, { match as cafeMatch } from './cafe.mjs';
import beaute, { match as beauteMatch } from './beaute.mjs';
import artisan, { match as artisanMatch } from './artisan.mjs';
import generique from './generique.mjs';

export const LANG_CODE = { Français: 'fr', Nederlands: 'nl', English: 'en', Español: 'es', Português: 'pt', Italiano: 'it' };
export const PAGE_CODE = { Accueil: 'accueil', 'Services ou carte': 'services', 'À propos': 'a-propos', Galerie: 'galerie', 'Avis clients': 'avis', Contact: 'contact', FAQ: 'faq', Tarifs: 'tarifs', Équipe: 'equipe', Actualités: 'actualites', Boutique: 'boutique' };
const PAGE_ORDER = ['accueil', 'services', 'a-propos', 'galerie', 'avis', 'tarifs', 'equipe', 'actualites', 'boutique', 'faq', 'contact'];
const MAX_PAGES = { quartz: 3, opale: 7, diamant: 15 };
export const ACCENT = { lumen: '#b35730', nacre: '#24382f', chene: '#a2602a', canopee: '#2f6b4f' };
export const ACCENT2 = { lumen: '#e3a86b', nacre: '#c9a27a', chene: '#d79a5b', canopee: '#79c2d4' };
export const DEFAULT_LAYOUT = { lumen: 'split', nacre: 'bleed', chene: 'split', canopee: 'split' };
export const DEFAULT_SCENE = { lumen: 'orbs', nacre: 'orbs', chene: 'shards', canopee: 'orbs' };
const LIBRARIES = { cafe, beaute, artisan, generique };

/** Which library fits the sector the client typed ("Salon de coiffure à Namur" → beaute). */
export function sectorOf(sector = '', theme = '') {
  const s = String(sector);
  if (beauteMatch.test(s)) return 'beaute';
  if (cafeMatch.test(s)) return 'cafe';
  if (artisanMatch.test(s)) return 'artisan';
  if (!s.trim()) return { lumen: 'cafe', nacre: 'beaute', chene: 'artisan' }[theme] || 'generique';
  return 'generique';
}

const hex = (v) => (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(v || '').trim()) ? String(v).trim().toLowerCase() : '');

/**
 * @param {object} p   project from GET /api/agent/jobs (plan, theme, accent, accent2, layout, logo, pages,
 *                     features, languages, sector, objective, domain, inspiration, colors_note, client…)
 * @param {object} [o] { taskId, city, phone, email, address, logo (photo name), today (YYYY-MM-DD) }
 */
export function buildDraft(p = {}, o = {}) {
  const plan = ['quartz', 'opale', 'diamant'].includes(p.plan) ? p.plan : 'quartz';
  const theme = ['lumen', 'nacre', 'chene', 'canopee'].includes(p.theme) ? p.theme : 'lumen';
  const features = Array.isArray(p.features) ? p.features : [];
  const company = String(p.client?.company || p.client?.name || 'Votre entreprise').trim();
  const ctx = context({ company, sector: p.sector, city: o.city, features, plan, person: p.client?.name });
  const sector = sectorOf(p.sector, theme);
  const lib = LIBRARIES[sector](ctx);

  // languages: main language first (the client's own, when the site has it)
  const languages = [...new Set((p.languages || []).map((l) => LANG_CODE[l] || (Object.values(LANG_CODE).includes(l) ? l : null)).filter(Boolean))];
  if (!languages.length) languages.push('fr');
  const own = LANG_CODE[p.client?.language] || p.client?.language;
  const main = languages.includes(own) ? own : languages[0];
  const langs = [main, ...languages.filter((l) => l !== main)];
  const todo = langs.some((l) => l !== 'fr');
  /** A French text, copied to the other languages and marked until someone translates it. */
  const T = (s) => {
    const fr = nb(s);
    const v = Object.fromEntries(langs.map((l) => [l, fr]));
    return todo ? { ...v, _todo_translate: true } : v;
  };
  const TT = (list) => list.map(T);

  // pages: configurator names → page ids; Accueil and Contact always; the shop is Diamant only
  const asked = new Set((p.pages || []).map((x) => PAGE_CODE[x] || (PAGE_ORDER.includes(x) ? x : null)).filter(Boolean));
  asked.add('accueil');
  asked.add('contact');
  if (plan === 'diamant' && features.some((f) => /boutique/i.test(f))) asked.add('boutique');
  if (plan !== 'diamant') asked.delete('boutique');
  // the configurator already caps the pages; a hand-made order is capped here (home and contact kept)
  const cap = MAX_PAGES[plan];
  const optional = PAGE_ORDER.filter((x) => asked.has(x) && x !== 'accueil' && x !== 'contact').slice(0, cap - 2);
  const pages = PAGE_ORDER.filter((x) => x === 'accueil' || x === 'contact' || optional.includes(x));
  const has = (x) => pages.includes(x);

  const accent = hex(p.accent) || ACCENT[theme];
  const accent2 = hex(p.accent2) || ACCENT2[theme];
  const layout = p.layout || {};
  const design = plan === 'quartz' ? undefined : {
    hero: ['split', 'bleed', 'center'].includes(layout.hero) ? layout.hero : DEFAULT_LAYOUT[theme],
    shape: ['square', 'soft', 'round'].includes(layout.shape) ? layout.shape : undefined,
    mood: ['calme', 'vive'].includes(layout.mood) ? layout.mood : 'calme',
    ...(plan === 'diamant' ? { scene: DEFAULT_SCENE[theme] } : {}),
  };
  if (design && !design.shape) delete design.shape;

  const link = (l) => ({ label: T(l.label), href: l.href });
  const fiches = [];
  const item = (it) => {
    const out = { name: T(it.name) };
    if (it.desc) out.desc = T(it.desc);
    if (it.slug) {
      const n = fiches.length + 1;
      fiches.push(it.slug);
      Object.assign(out, { slug: T(it.slug), text: TT(it.text), points: TT(it.points), image: `service-${n}`, image_alt: T(it.name) });
    }
    return out;
  };

  const today = o.today || new Date().toISOString().slice(0, 10);
  const domain = String(p.domain || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '').trim();
  const site = {
    $comment: `Brouillon complet écrit par « init » (bibliothèque ${sector}). Relisez chaque texte avec le cahier des charges, ajoutez les photos, les prix et les horaires, traduisez les textes marqués "_todo_translate", puis « npm run site -- check <slug> --strict ».`,
    project_id: p.id || '',
    ...(o.taskId ? { task_id: o.taskId } : {}),
    plan,
    theme,
    status: 'draft',
    site_url: domain ? `https://${domain}` : '',
    languages: langs,
    pages,
    colors: { accent, accent2 },
    ...(design ? { design } : {}),
    brand: {
      name: company,
      tagline: T(lib.tagline),
      phone: o.phone || p.client?.phone || '',
      email: o.email || p.client?.email || '',
      address: o.address || '',
      company_number: '',
      booking_url: '',
      instagram: '',
      facebook: '',
      ...(o.logo ? { logo: o.logo } : {}),
    },
    seo: { title: T(lib.seo.title.slice(0, 70)), description: T(lib.seo.description) },
    hero: {
      kicker: T(lib.hero.kicker),
      title: T(lib.hero.title),
      text: T(lib.hero.text),
      image: 'hero',
      image_alt: T(lib.hero.image_alt),
      cta: link(lib.hero.cta),
      cta2: has('services') ? link(lib.hero.cta2) : link({ label: 'Nous écrire', href: 'page:contact' }),
    },
    ...(plan === 'diamant' ? { ticker: TT(lib.ticker.filter(Boolean)) } : {}),
    promises: lib.promises.map((x) => ({ title: T(x.title), text: T(x.text) })),
    offer: {
      kind: lib.offer.kind,
      title: T(lib.offer.title),
      intro: T(lib.offer.intro),
      groups: lib.offer.groups.map((g) => ({ name: T(g.name), items: g.items.map(item) })),
    },
    about: { title: T(lib.about.title), text: TT(lib.about.text), image: 'about', image_alt: T(lib.about.image_alt) },
    ...(has('galerie') ? { gallery: { title: T(lib.gallery.title), images: lib.gallery.alts.map((alt, i) => ({ src: `galerie-${i + 1}`, alt: T(alt) })) } } : {}),
    ...(has('avis') ? { reviews: { google_url: '', items: [] } } : {}),
    faq: lib.faq.map((f) => ({ q: T(f.q), a: T(f.a) })),
    ...(has('tarifs') ? {
      prices: {
        intro: T(lib.prices.intro),
        items: lib.prices.items.map((x) => ({ name: T(x.name), price: x.price ? T(x.price) : '', ...(x.unit ? { unit: T(x.unit) } : {}), ...(x.text ? { text: T(x.text) } : {}), features: TT(x.features || []) })),
        ...(lib.prices.note ? { note: T(lib.prices.note) } : {}),
      },
    } : {}),
    ...(has('equipe') ? { team: [{ name: ctx.person || company, role: T(lib.team.role), text: T(lib.team.text), image: 'equipe-1' }] } : {}),
    ...(has('actualites') ? { news: lib.news.map((n) => ({ date: today, title: T(n.title), text: T(n.text) })) } : {}),
    ...(has('boutique') ? { shop: { intro: T(lib.shop.intro), note: T(lib.shop.note), items: [] } } : {}),
    hours: { mon: '', tue: '', wed: '', thu: '', fri: '', sat: '', sun: '', note: T(lib.hoursNote) },
    ...((lib.areas || []).length ? { areas: lib.areas } : {}),
    contact: { form: true, text: T(lib.contact.text) },
    brief: {
      secteur: p.sector || '', objectif: p.objective || '', couleurs: { accent, accent2, note: p.colors_note || '' },
      inspiration: p.inspiration || '', fonctions: features, domaine: p.domain || '', langue_echanges: p.client?.language || '',
      formule: plan, bibliotheque: sector,
      regles: 'Textes vrais et vérifiables : aucun avis inventé, aucun chiffre non confirmé par le client. Heures au format 08:00-12:00, 13:00-18:00 ; jour vide = fermé.',
    },
  };

  // what to ask the client for: the photos the draft expects, with what each one should show
  const photos = [
    { name: 'hero', what: lib.shotList?.hero || 'la photo principale' },
    { name: 'about', what: lib.shotList?.about || 'l\'équipe ou le lieu' },
    ...fiches.map((s, i) => ({ name: `service-${i + 1}`, what: `la prestation « ${s} »` })),
    ...(has('galerie') ? lib.gallery.alts.map((alt, i) => ({ name: `galerie-${i + 1}`, what: alt.toLowerCase() })) : []),
    ...(has('equipe') ? [{ name: 'equipe-1', what: `portrait de ${ctx.person || 'la personne de contact'}` }] : []),
  ];
  return { site, sector, photos, translate: todo ? langs.filter((l) => l !== 'fr') : [] };
}
