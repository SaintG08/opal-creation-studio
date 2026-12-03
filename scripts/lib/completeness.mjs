// Content check of a client site (clients/<slug>/site.json), with no file access: the CLI loads the
// files and prints, this module only judges. Three levels:
//   errors    the site cannot be built correctly (unknown theme, broken colour, too many pages…)
//   blockers  the site builds, but cannot be delivered (a page without content, a text left empty or
//             with "TODO", a translation still to do, an incomplete service sheet, a contact form with
//             nowhere to send, a Diamant site without its mist intro…). `check --strict` and `build`
//             refuse them.
//   warnings  worth a look, never blocking.

import { DAY_KEY } from '../../shared/dated.ts';

export const LANGS = ['fr', 'nl', 'en', 'es', 'pt', 'it'];
export const PAGE_IDS = ['accueil', 'services', 'a-propos', 'galerie', 'avis', 'tarifs', 'equipe', 'actualites', 'boutique', 'faq', 'contact'];
export const THEMES = ['lumen', 'nacre', 'chene', 'canopee'];
export const FONTS = ['fraunces', 'cormorant', 'archivo', 'geist'];
export const SCENES = ['shards', 'orbs', 'waves', 'none'];
export const MAX_PAGES = { quartz: 3, opale: 7, diamant: 15 }; // offer v4 (src/lib/pricing.ts)
export const MIN_FICHES = 3;
export const MIN_FAQ = 5;
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** Addresses already used by standard pages, in every language (client-kit/src/lib/i18n.ts SLUG). */
export const FIXED_SLUGS = new Set(['services', 'diensten', 'servicios', 'servicos', 'servizi', 'carte', 'menukaart', 'menu', 'carta', 'a-propos', 'over-ons', 'about', 'sobre-nosotros', 'sobre-nos', 'chi-siamo', 'galerie', 'galerij', 'gallery', 'galeria', 'galleria', 'avis', 'reviews', 'opiniones', 'avaliacoes', 'recensioni', 'contact', 'contacto', 'contatti', 'faq', 'preguntas', 'perguntas', 'tarifs', 'tarieven', 'prices', 'precios', 'precos', 'prezzi', 'equipe', 'team', 'equipo', 'equipa', 'actualites', 'nieuws', 'news', 'noticias', 'notizie', 'boutique', 'winkel', 'shop', 'tienda', 'loja', 'negozio', 'merci', 'bedankt', 'thank-you', 'gracias', 'obrigado', 'grazie', 'confidentialite', 'privacy', 'privacidad', 'privacidade', 'nl', 'en', 'es', 'pt', 'it', 'fr', 'img', '_astro']);

/** Keys whose value is read by visitors (a sentence, a label, a title). */
const TEXT_KEYS = new Set(['title', 'text', 'intro', 'desc', 'label', 'kicker', 'tagline', 'description', 'q', 'a', 'note', 'role', 'image_alt', 'alt', 'value', 'unit', 'time', 'tag', 'badge', 'name', 'points', 'features']);
/** Plain strings that are the same in every language by nature (names, prices, links, dates). */
const PLAIN_OK = /^(brand\.name|team\.\d+\.name|reviews\.items\.\d+\.author|.*\.price|.*\.href|.*\.src|.*\.image|.*\.date|.*\.slug(\.\w+)?|brief\..*)$/;
/** Left-over placeholders: never on a delivered site. */
export const FILLER = /\bTODO\b|\bTBD\b|\blorem\b|\bipsum\b|\bx{3,}\b|à compléter|a completer|à remplir|texte à venir|texte de remplissage|placeholder|\bdummy\b|\[\s*(?:nom|ville|texte|prix|à|a)\b[^\]]*\]|\{\{[^}]*\}\}/i;

export const slugify = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
export const isHex = (v) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v || '');

/** A translated text: { "fr": "…", "nl": "…" } (plus the "_todo_translate" mark of a draft copy). */
export const isLangObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v).length > 0 && Object.keys(v).every((k) => LANGS.includes(k) || k === '_todo_translate')
  && Object.keys(v).some((k) => LANGS.includes(k));

/** The text in a language (main language when missing), as the kit shows it. */
export function textIn(v, lang, main = lang) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (isLangObject(v)) return v[lang] ?? v[main] ?? '';
  return '';
}

function luminance(hex) {
  const c = hex.replace('#', '');
  const n = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

/** Items of the services / menu list that have their own page (a "fiche": slug + long text + points). */
export const fichesOf = (site) => (site?.offer?.groups || []).flatMap((g) => (g.items || []).filter((it) => it && it.slug));

/** Does a text hold something real? */
const filled = (v, langs) => {
  if (typeof v === 'string') return v.trim().length > 0;
  if (isLangObject(v)) return langs.every((l) => String(v[l] ?? '').trim().length > 0);
  return false;
};

/**
 * Judges a site.json.
 * @param {object} site  the parsed site.json
 * @param {{ manifest?: Record<string, unknown>, slug?: string }} [opts]  manifest = images.json (photo names that exist)
 * @returns {{ errors: string[], blockers: string[], warnings: string[] }}
 */
export function checkSite(site, opts = {}) {
  const errors = [], blockers = [], warnings = [];
  const { manifest, slug = '<client>' } = opts;
  if (!site || typeof site !== 'object') return { errors: ['site.json vide ou illisible.'], blockers, warnings };
  const langs = Array.isArray(site.languages) ? site.languages : [];
  const pages = Array.isArray(site.pages) ? site.pages : [];
  const has = (p) => pages.includes(p);
  const plan = site.plan;
  const b = site.brand || {};
  const d = site.design;

  // ---- structure (errors: the build would be wrong)
  if (!THEMES.includes(site.theme)) errors.push(`Thème inconnu : ${site.theme} (possibles : ${THEMES.join(', ')}).`);
  if (!MAX_PAGES[plan]) errors.push(`Formule inconnue : ${plan}`);
  if (!langs.length || langs.some((l) => !LANGS.includes(l))) errors.push(`Langues invalides : ${JSON.stringify(langs)}`);
  if (new Set(langs).size !== langs.length) errors.push('Une langue est indiquée deux fois.');
  const bad = pages.filter((p) => !PAGE_IDS.includes(p));
  if (bad.length) errors.push(`Pages inconnues : ${bad.join(', ')} (possibles : ${PAGE_IDS.join(', ')})`);
  if (pages.some((x) => String(x).startsWith('x:'))) errors.push('Les pages sur mesure se déclarent dans extra_pages, pas dans pages.');
  const extraPages = plan === 'quartz' ? [] : site.extra_pages || [];
  if (plan === 'quartz' && (site.extra_pages || []).length) warnings.push('extra_pages est ignoré en Quartz.');
  const total = pages.length + extraPages.length;
  if (MAX_PAGES[plan] && total > MAX_PAGES[plan]) errors.push(`${total} pages pour la formule ${plan} (maximum ${MAX_PAGES[plan]}).`);
  const keys = new Set();
  for (const [i, x] of extraPages.entries()) {
    if (!/^[a-z0-9-]+$/.test(x.key || '')) errors.push(`extra_pages.${i}.key « ${x.key} » : lettres minuscules, chiffres, tirets.`);
    if (keys.has(x.key)) errors.push(`extra_pages : la clé « ${x.key} » est utilisée deux fois.`);
    keys.add(x.key);
    if (!(x.sections || []).length) blockers.push(`extra_pages.${i} (« ${x.key} ») n'a aucune section.`);
    for (const l of langs) {
      const s = slugify(typeof x.slug === 'string' ? x.slug : x.slug?.[l]);
      if (FIXED_SLUGS.has(s)) errors.push(`extra_pages.${i}.slug (${l}) « ${s} » est déjà l'adresse d'une page standard.`);
    }
  }
  if (has('boutique') && plan !== 'diamant') errors.push('La boutique est réservée à la formule Diamant.');
  for (const [i, it] of (site.shop?.items || []).entries()) {
    if (!site.demo && !/^https:\/\//.test(it.buy_url || '')) blockers.push(`shop.items.${i}.buy_url : lien de paiement https:// obligatoire (lien de paiement Stripe du client).`);
    if (!filled(it.price, langs)) blockers.push(`shop.items.${i}.price : prix manquant.`);
  }
  if (plan !== 'diamant' && (site.ticker || []).length) warnings.push('ticker est ignoré hors Diamant.');
  if (d?.scene && !SCENES.includes(d.scene)) errors.push(`design.scene « ${d.scene} » : ${SCENES.join(', ')}.`);
  if (d?.scene && plan !== 'diamant') warnings.push('design.scene (3D) est ignoré hors Diamant.');
  if (!b.name) errors.push('brand.name est vide.');
  if (!b.phone && !b.email) blockers.push('Ni téléphone ni e-mail (brand.phone, brand.email) : le visiteur ne peut pas joindre le client.');
  if (!b.address) warnings.push('Adresse vide : utile pour Google (référencement local).');
  if (!b.company_number && !site.demo) warnings.push('Numéro d\'entreprise (BCE) vide : obligatoire sur le site d\'une entreprise belge.');
  if (site.status === 'live' && !site.site_url) errors.push('status « live » sans site_url.');
  if (b.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)) errors.push(`E-mail invalide : ${b.email}`);
  if (site.colors?.accent && !isHex(site.colors.accent)) errors.push(`Couleur invalide : colors.accent ${site.colors.accent} (format #rrggbb).`);
  if (site.colors?.accent2 && !isHex(site.colors.accent2)) errors.push(`Couleur invalide : colors.accent2 ${site.colors.accent2} (format #rrggbb).`);
  for (const [day, v] of Object.entries(site.hours || {})) {
    if (day === 'note' || !v) continue;
    if (!DAYS.includes(day)) errors.push(`hours.${day} : jour inconnu (mon … sun).`);
    else if (!/^\d{1,2}:\d{2}-\d{1,2}:\d{2}(,\s*\d{1,2}:\d{2}-\d{1,2}:\d{2})*$/.test(v)) errors.push(`Horaire ${day} « ${v} » : format attendu 08:00-12:00, 13:00-18:00 (vide = fermé).`);
  }
  if (site.hours && !DAYS.some((day) => site.hours[day])) blockers.push('Horaires : aucun jour ouvert. Indiquez les horaires (08:00-12:00, 13:00-18:00) ou retirez le bloc « hours ».');

  // notice band and availability (the client edits them; the site is rebuilt on the days they change)
  const n = site.notice;
  if (n) {
    for (const k of ['from', 'to']) if (n[k] && !DAY_KEY.test(n[k])) errors.push(`notice.${k} « ${n[k]} » : date au format AAAA-MM-JJ.`);
    if (DAY_KEY.test(n.from || '') && DAY_KEY.test(n.to || '') && n.to < n.from) errors.push(`notice : la fin (${n.to}) est avant le début (${n.from}).`);
    if (n.tone && !['info', 'fermeture', 'promotion'].includes(n.tone)) errors.push(`notice.tone « ${n.tone} » : info, fermeture ou promotion.`);
  }
  for (const [i, it] of (site.availability?.items || []).entries()) {
    if (it?.date && !DAY_KEY.test(it.date)) errors.push(`availability.items.${i}.date « ${it.date} » : date au format AAAA-MM-JJ.`);
    if (it?.places != null && !(Number.isInteger(it.places) && it.places >= 0)) errors.push(`availability.items.${i}.places « ${it.places} » : un nombre entier, 0 ou plus.`);
  }

  // design made for the client (Opale and Diamant only)
  if (d && plan === 'quartz' && (d.hero || d.shape || d.font || Object.keys(d.palette || {}).length)) warnings.push('« design » est ignoré en Quartz (seule la couleur d\'accent change).');
  if (d && plan !== 'quartz') {
    if (d.hero && !['split', 'bleed', 'center'].includes(d.hero)) errors.push(`design.hero « ${d.hero} » : split, bleed ou center.`);
    if (d.shape && !['square', 'soft', 'round'].includes(d.shape)) errors.push(`design.shape « ${d.shape} » : square, soft ou round.`);
    if (d.mood && !['calme', 'vive'].includes(d.mood)) errors.push(`design.mood « ${d.mood} » : calme ou vive.`);
    if (d.font && !FONTS.includes(d.font)) errors.push(`design.font « ${d.font} » : ${FONTS.join(', ')}.`);
    for (const [k, v] of Object.entries(d.palette || {})) {
      if (!['bg', 'bg2', 'ink', 'ink2', 'muted', 'line', 'dark', 'accent2'].includes(k)) errors.push(`design.palette.${k} : clé inconnue.`);
      else if (!isHex(v)) errors.push(`design.palette.${k} « ${v} » : format #rrggbb.`);
    }
    const p = d.palette || {};
    const pairs = [['ink', 'bg', 'texte sur le fond'], ['ink', 'bg2', 'texte sur le fond secondaire'], ['ink2', 'bg', 'texte secondaire sur le fond'], ['muted', 'bg', 'texte discret sur le fond']];
    for (const [x, y, label] of pairs) if (isHex(p[x]) && isHex(p[y]) && contrast(p[x], p[y]) < 4.5) errors.push(`Contraste trop faible (${contrast(p[x], p[y]).toFixed(1)}:1, minimum 4,5) : ${label} (design.palette.${x} / ${y}).`);
    if (isHex(p.dark) && contrast(p.dark, '#ffffff') < 7) warnings.push(`design.palette.dark ${p.dark} est clair : les bandes sombres (horaires, pied de page) seront peu lisibles.`);
  }
  for (const k of ['maps_embed', 'booking_embed']) {
    const v = b[k];
    if (!v) continue;
    if (!/^https:\/\//.test(v)) errors.push(`brand.${k} doit commencer par https://`);
    if (plan === 'quartz') warnings.push(`brand.${k} est ignoré en Quartz (aucun script) : mettez plutôt un lien (maps_url, booking_url).`);
  }

  // ---- Diamant: the mist intro is part of the offer, it cannot be switched off
  if (plan === 'diamant') {
    if (d?.mist === false || d?.mist === 'none' || d?.intro === false || d?.intro === 'none') blockers.push('Diamant sans entrée en brume : retirez « mist »/« intro » de design (l\'entrée fait partie de la formule).');
    if (!isHex(site.colors?.accent)) blockers.push('Diamant : colors.accent (#rrggbb) est nécessaire pour teinter l\'entrée en brume.');
  }

  // ---- every requested page has its content
  if (!has('accueil')) blockers.push('La page Accueil manque dans « pages ».');
  if (!has('contact')) blockers.push('La page Contact manque dans « pages ».');
  if (!filled(site.hero?.title, langs)) blockers.push('Accueil : hero.title est vide.');
  if (!filled(site.hero?.text, langs)) blockers.push('Accueil : hero.text est vide.');
  if (!filled(site.seo?.title, langs) || !filled(site.seo?.description, langs)) blockers.push('seo.title et seo.description sont nécessaires (Google, partage).');
  const need = {
    services: () => (site.offer?.groups || []).some((g) => (g.items || []).length) || 'aucune prestation dans offer.groups',
    'a-propos': () => (site.about?.text || []).length > 0 || 'about.text est vide',
    galerie: () => (site.gallery?.images || []).length >= 3 || 'au moins 3 photos dans gallery.images',
    avis: () => (site.reviews?.items || []).length > 0 || 'aucun avis. Ajoutez de vrais avis (Google, e-mails), recopiés avec l\'accord des clients',
    faq: () => (site.faq || []).length >= MIN_FAQ || `au moins ${MIN_FAQ} questions dans faq (${(site.faq || []).length} pour l'instant)`,
    tarifs: () => (site.prices?.items || []).length > 0 || 'aucune formule dans prices.items',
    equipe: () => (site.team || []).length > 0 || 'aucun membre dans team',
    actualites: () => (site.news || []).length > 0 || 'aucun article dans news',
    boutique: () => (site.shop?.items || []).length > 0 || 'aucun produit dans shop.items',
    contact: () => !!site.contact || 'le bloc contact manque',
  };
  const label = { services: 'Services', 'a-propos': 'À propos', galerie: 'Galerie', avis: 'Avis', faq: 'FAQ', tarifs: 'Tarifs', equipe: 'Équipe', actualites: 'Actualités', boutique: 'Boutique', contact: 'Contact' };
  for (const p of pages) {
    const ok = need[p]?.();
    if (ok !== undefined && ok !== true) blockers.push(`Page ${label[p]} : ${ok}.`);
  }
  if (!has('faq') && site.faq && site.faq.length && site.faq.length < 3) warnings.push('La FAQ de l\'accueil compte moins de 3 questions.');
  if (site.hero?.cta?.href === 'booking' && !b.booking_url) blockers.push('Le bouton principal mène à la réservation, mais brand.booking_url est vide (lien de l\'outil de réservation du client).');
  for (const [i, it] of (site.prices?.items || []).entries()) if (!filled(it.price, langs)) blockers.push(`prices.items.${i}.price : prix manquant.`);

  // ---- service sheets: at least 3, each one complete, each with its own page
  const fiches = fichesOf(site);
  if (has('services')) {
    if (fiches.length < MIN_FICHES) blockers.push(`Services : ${fiches.length} fiche(s) détaillée(s), il en faut au moins ${MIN_FICHES} (prestations avec slug, text, points, image).`);
    const seen = Object.fromEntries(langs.map((l) => [l, new Set()]));
    (site.offer?.groups || []).forEach((g, gi) => (g.items || []).forEach((it, ii) => {
      if (!it?.slug) return;
      const at = `offer.groups.${gi}.items.${ii}`;
      const missing = [];
      if (!filled(it.name, langs)) missing.push('name');
      if (!filled(it.desc, langs)) missing.push('desc (une phrase)');
      const paras = Array.isArray(it.text) ? it.text.filter((x) => filled(x, langs)) : [];
      if (paras.length < 2) missing.push('text (2 paragraphes au moins)');
      const points = Array.isArray(it.points) ? it.points.filter((x) => filled(x, langs)) : [];
      if (points.length < 3) missing.push('points (3 au moins)');
      if (!it.image) missing.push('image');
      if (!filled(it.image_alt, langs) && it.image) missing.push('image_alt');
      if (missing.length) blockers.push(`Fiche incomplète ${at} (« ${textIn(it.name, langs[0]) || '?'} ») : ${missing.join(', ')}.`);
      for (const l of langs) {
        const s = slugify(textIn(it.slug, l, langs[0]));
        if (!s) { errors.push(`${at}.slug (${l}) est vide.`); continue; }
        if (seen[l].has(s)) errors.push(`${at}.slug (${l}) « ${s} » est déjà l'adresse d'une autre fiche.`);
        seen[l].add(s);
      }
    }));
  } else if (fiches.length) warnings.push('Des fiches de services existent mais la page Services n\'est pas choisie : elles ne sont pas publiées.');

  // ---- contact form: it must send somewhere
  if (has('contact') && site.contact && site.contact.form !== false) {
    const endpoint = site.form_endpoint;
    if (endpoint && !/^https:\/\//.test(endpoint)) errors.push('form_endpoint doit commencer par https://');
    if (!site.demo && !endpoint && !site.project_id) blockers.push('Le formulaire de contact n\'a pas d\'action : project_id est vide (les messages ne seraient remis à personne).');
  }
  if (!site.project_id && !site.demo && !(has('contact') && site.contact?.form !== false)) warnings.push('project_id vide : le studio ne saura pas à quel projet ce site appartient.');

  // ---- every text: written, no placeholder, translated, photos that exist
  const toTranslate = [];
  const walk = (v, path) => {
    if (path.startsWith('brief') || path.startsWith('$comment') || path.startsWith('_')) return;
    const key = path.split('.').filter((k) => !/^\d+$/.test(k)).pop() || '';
    if (typeof v === 'string') {
      if (FILLER.test(v)) blockers.push(`Texte de remplissage à remplacer : ${path} (« ${v.slice(0, 60)} »)`);
      if (TEXT_KEYS.has(key) && !v.trim() && !/^(hours|notice)\./.test(path)) blockers.push(`Texte vide : ${path}`);
      if (langs.length > 1 && TEXT_KEYS.has(key) && /[a-zà-ÿ]{3,}\s+[a-zà-ÿ]{3,}/i.test(v) && !PLAIN_OK.test(path)) warnings.push(`Texte non traduit (même texte dans toutes les langues) : ${path}`);
      if (manifest && (key === 'image' || key === 'src' || key === 'logo') && v && !manifest[v]) errors.push(`Photo introuvable « ${v} » (${path}) : ajoutez clients/${slug}/photos/${v}.jpg puis relancez.`);
      return;
    }
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}.${i}`));
    if (v && typeof v === 'object') {
      if (isLangObject(v)) {
        if (v._todo_translate) toTranslate.push(path);
        for (const l of langs) {
          const s = v[l];
          if (s == null || !String(s).trim()) blockers.push(`Texte vide (${l}) : ${path}`);
          else if (FILLER.test(s)) blockers.push(`Texte de remplissage à remplacer (${l}) : ${path} (« ${String(s).slice(0, 60)} »)`);
        }
        return;
      }
      for (const k of Object.keys(v)) {
        if (k === '_todo_translate') { if (v[k]) toTranslate.push(path || 'site'); continue; }
        walk(v[k], path ? `${path}.${k}` : k);
      }
    }
  };
  walk(site, '');
  if (toTranslate.length) {
    const shown = toTranslate.slice(0, 4).join(', ');
    blockers.push(`À traduire (${langs.slice(1).join(', ') || 'autres langues'}) : ${toTranslate.length} texte(s) encore marqués "_todo_translate" (${shown}${toTranslate.length > 4 ? ', …' : ''}). Traduisez-les puis retirez la marque.`);
  }
  for (const [i, g] of (site.gallery?.images || []).entries()) if (!filled(g.alt, langs)) blockers.push(`Texte alternatif manquant : gallery.images.${i}.alt`);
  if (site.hero?.image && !filled(site.hero.image_alt, langs)) blockers.push('Texte alternatif manquant : hero.image_alt');
  if (site.about?.image && !filled(site.about.image_alt, langs)) blockers.push('Texte alternatif manquant : about.image_alt');

  const uniq = (a) => [...new Set(a)];
  return { errors: uniq(errors), blockers: uniq(blockers), warnings: uniq(warnings) };
}

/** True when nothing stops the delivery. */
export const deliverable = (r) => !r.errors.length && !r.blockers.length;
