// Client-site factory. One folder per client in clients/<slug>/ (content, photos, built site),
// one shared design in client-kit/. Commands (npm run site -- <command> …):
//
//   init <project-id>            create clients/<slug>/site.json from the request (agent API)
//   photos <slug>                photos/*.jpg|png → public/img/*.webp (2 sizes) + images.json + favicon
//   check <slug> [--strict]      content check: missing texts, translations, photos, pages, hours…
//   dev <slug>                   live preview on http://127.0.0.1:4330
//   preview <slug>               serve the built site (clients/<slug>/dist) on http://127.0.0.1:4330
//   build <slug> [--strict]      photos + check + build + quality check of the built site (weight, links, scripts)
//   deploy <slug> [--name x]     publish clients/<slug>/dist on Cloudflare Pages (wrangler login needed)
//   submit <task-id> <url> [txt] hand the result to the studio (fiche goes to your validation box)
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, extname, basename, dirname, relative } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLIENTS = join(ROOT, 'clients');
const [, , cmd, ...rest] = process.argv;
const flags = new Set(rest.filter((a) => a.startsWith('--')));
const args = rest.filter((a) => !a.startsWith('--'));
const flagValue = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };

const LANG_CODE = { Français: 'fr', Nederlands: 'nl', English: 'en', Español: 'es', Português: 'pt', Italiano: 'it' };
const PAGE_CODE = { Accueil: 'accueil', 'Services ou carte': 'services', 'À propos': 'a-propos', Galerie: 'galerie', 'Avis clients': 'avis', Contact: 'contact', FAQ: 'faq', Tarifs: 'tarifs', Équipe: 'equipe', Actualités: 'actualites', Boutique: 'boutique' };
const PAGE_IDS = Object.values(PAGE_CODE);
const MAX_PAGES = { quartz: 3, opale: 7, diamant: 15 }; // offer v4 (src/lib/pricing.ts)
const FIXED_SLUGS = new Set(['services', 'diensten', 'servicios', 'servicos', 'servizi', 'carte', 'menukaart', 'menu', 'carta', 'a-propos', 'over-ons', 'about', 'sobre-nosotros', 'sobre-nos', 'chi-siamo', 'galerie', 'galerij', 'gallery', 'galeria', 'galleria', 'avis', 'reviews', 'opiniones', 'avaliacoes', 'recensioni', 'contact', 'contacto', 'contatti', 'faq', 'preguntas', 'perguntas', 'tarifs', 'tarieven', 'prices', 'precios', 'precos', 'prezzi', 'equipe', 'team', 'equipo', 'equipa', 'actualites', 'nieuws', 'news', 'noticias', 'notizie', 'boutique', 'winkel', 'shop', 'tienda', 'loja', 'negozio', 'merci', 'bedankt', 'thank-you', 'gracias', 'obrigado', 'grazie', 'confidentialite', 'privacy', 'privacidad', 'privacidade', 'nl', 'en', 'es', 'pt', 'it', 'fr', 'img', '_astro']);
// same budget as src/lib/quality.ts (what the agents receive)
const BUDGET = { quartz: { pageKB: 900, jsKB: 60 }, opale: { pageKB: 1200, jsKB: 90 }, diamant: { pageKB: 1800, jsKB: 650 } };
const ACCENT = { lumen: '#b35730', nacre: '#24382f', chene: '#a2602a' };

const red = (s) => `\x1b[31m${s}\x1b[0m`, green = (s) => `\x1b[32m${s}\x1b[0m`, yellow = (s) => `\x1b[33m${s}\x1b[0m`, bold = (s) => `\x1b[1m${s}\x1b[0m`;
const die = (msg) => { console.error(red(`✗ ${msg}`)); process.exit(1); };
const dir = (slug) => {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) die('Indique le dossier du client (lettres minuscules, chiffres, tirets).');
  return join(CLIENTS, slug);
};
const readSite = async (slug) => {
  const p = join(dir(slug), 'site.json');
  if (!existsSync(p)) die(`Introuvable : clients/${slug}/site.json (commence par « init »).`);
  try { return JSON.parse(await readFile(p, 'utf8')); } catch (e) { die(`site.json n'est pas un JSON valide : ${e.message}`); }
};

/** Studio address and agent token: environment first, then .dev.vars (local test). */
function studio() {
  const vars = {};
  const p = join(ROOT, '.dev.vars');
  if (existsSync(p)) for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) vars[m[1]] = m[2];
  }
  const url = (process.env.OCS_STUDIO || (vars.DEV_MODE ? 'http://localhost:4321' : vars.SITE_URL) || 'http://localhost:4321').replace(/\/$/, '');
  const token = process.env.AGENT_TOKEN || vars.AGENT_TOKEN;
  if (!token) die('AGENT_TOKEN introuvable (variable d\'environnement ou .dev.vars).');
  return { url, token };
}

const run = (bin, argv, env = {}) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [bin, ...argv], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`code ${code}`))));
});
const astro = (slug, what) => run(join(ROOT, 'node_modules', 'astro', 'astro.js'), [what, '--root', 'client-kit'], { OCS_CLIENT: slug });

const slugify = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'client';

// ---------------------------------------------------------------- init
async function init(id) {
  if (!id) die('Indique l\'identifiant du projet (pr_…) ou de la tâche, visible dans le dossier de l\'espace studio.');
  const { url, token } = studio();
  let res;
  try { res = await fetch(`${url}/api/agent/jobs`, { headers: { Authorization: `Bearer ${token}` } }); }
  catch { die(`Le studio ne répond pas sur ${url} (lance « npm run dev » ou règle OCS_STUDIO).`); }
  if (!res.ok) die(`Le studio refuse l'accès (${res.status}). Vérifie AGENT_TOKEN.`);
  const { jobs } = await res.json();
  const job = jobs.find((j) => j.id === id || j.project?.id === id);
  if (!job?.project) die(`Aucune tâche en cours chez les agents pour « ${id} ».`);
  const p = job.project;
  const company = p.client?.company || p.client?.name || 'Client';
  const slug = flagValue('--slug') || slugify(company);
  const target = dir(slug);
  if (existsSync(join(target, 'site.json')) && !flags.has('--force')) die(`clients/${slug}/site.json existe déjà (ajoute --force pour l'écraser).`);

  const languages = (p.languages || []).map((l) => LANG_CODE[l]).filter(Boolean);
  if (!languages.length) languages.push('fr');
  const main = LANG_CODE[p.client?.language] && languages.includes(LANG_CODE[p.client.language]) ? LANG_CODE[p.client.language] : languages[0];
  const langs = [main, ...languages.filter((l) => l !== main)];
  const pages = (p.pages || []).map((x) => PAGE_CODE[x]).filter(Boolean);
  if (p.plan === 'diamant' && (p.features || []).some((f) => /boutique/i.test(f)) && !pages.includes('boutique')) pages.push('boutique');
  if (!pages.includes('accueil')) pages.unshift('accueil');
  if (!pages.includes('contact')) pages.push('contact');
  const has = (x) => pages.includes(x);
  const booking = (p.features || []).some((f) => /réservation/i.test(f));
  const menu = p.theme === 'lumen' || (p.features || []).some((f) => /menu|carte/i.test(f));
  const L = (hint) => ({ [main]: `TODO: ${hint}` });
  const items = (n, hint) => Array.from({ length: n }, () => ({ name: L(hint), desc: L('une ligne de description'), price: 'TODO' }));

  const site = {
    $comment: 'Contenu du site. Les textes se traduisent ainsi : { "fr": "…", "nl": "…" }. Remplace chaque TODO, puis « npm run site -- check ' + slug + ' ».',
    project_id: p.id,
    task_id: job.id,
    plan: p.plan || 'quartz',
    theme: p.theme || 'lumen',
    status: 'draft',
    site_url: p.domain ? `https://${p.domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}` : '',
    languages: langs,
    pages,
    colors: { accent: ACCENT[p.theme] || ACCENT.lumen },
    // Opale / Diamant: the designer makes the site the client's own (see docs/fabrication-sites.md)
    ...(p.plan && p.plan !== 'quartz' ? { design: { hero: { lumen: 'split', nacre: 'bleed', chene: 'split' }[p.theme] || 'split', shape: '', font: '', palette: {}, ...(p.plan === 'diamant' ? { scene: { lumen: 'orbs', nacre: 'orbs', chene: 'shards' }[p.theme] || 'shards' } : {}) } } : {}),
    brand: { name: company, tagline: L('2 à 4 mots : le métier'), phone: '', email: '', address: '', company_number: '', booking_url: booking ? 'TODO: lien de l\'outil de réservation' : '', instagram: '', facebook: '' },
    seo: { title: L(`${company} — métier à commune (60 caractères max)`), description: L('ce que vous faites, où, pour qui (155 caractères max)') },
    hero: { kicker: L(p.sector || 'métier · commune'), title: L('la promesse principale, en une phrase'), text: L('2 phrases : ce que le client gagne'), image: 'hero', image_alt: L('description de la photo'), cta: { label: L(booking ? 'Réserver' : 'Appeler'), href: booking ? 'booking' : 'tel' }, cta2: { label: L('Voir la carte ou les services'), href: 'page:services' } },
    promises: [1, 2, 3].map(() => ({ title: L('point fort'), text: L('une phrase') })),
    offer: { kind: menu ? 'menu' : 'services', title: L(menu ? 'La carte' : 'Nos services'), intro: L('une phrase d\'introduction'), groups: [{ name: L('catégorie'), items: items(3, 'prestation ou plat') }] },
    about: { title: L('titre de l\'histoire'), text: [L('paragraphe 1'), L('paragraphe 2')], image: 'about', image_alt: L('description de la photo'), facts: [{ value: L('chiffre'), label: L('ce qu\'il mesure') }] },
    gallery: { title: L('titre de la galerie'), images: [] },
    ...(p.plan === 'diamant' ? { ticker: [L('mot-clé'), L('mot-clé'), L('mot-clé'), L('mot-clé')] } : {}),
    ...(has('boutique') ? { shop: { intro: L('une phrase'), note: L('livraison ou retrait, délais'), items: [{ name: L('produit'), desc: L('une ligne'), price: 'TODO', image: '', buy_url: 'TODO: lien de paiement Stripe (buy.stripe.com/…)' }] } } : {}),
    ...(has('avis') ? { reviews: { google_url: '', items: [{ author: 'TODO', text: L('avis réel, recopié avec accord'), rating: 5, source: 'Google' }] } } : {}),
    ...(has('faq') ? { faq: [1, 2, 3, 4].map(() => ({ q: L('question fréquente'), a: L('réponse') })) } : {}),
    ...(has('tarifs') ? { prices: { intro: L('une phrase'), items: [{ name: L('formule'), price: 'TODO', unit: L('par …'), features: [L('ce qui est compris')] }] } } : {}),
    ...(has('equipe') ? { team: [{ name: 'TODO', role: L('rôle'), text: L('une phrase'), image: '' }] } : {}),
    ...(has('actualites') ? { news: [{ date: new Date().toISOString().slice(0, 10), title: L('titre'), text: L('2 phrases') }] } : {}),
    hours: { mon: '', tue: '', wed: '', thu: '', fri: '', sat: '', sun: '', note: L('ex. : fermé les jours fériés') },
    contact: { form: true, text: L('une phrase d\'invitation') },
    brief: {
      secteur: p.sector, objectif: p.objective, couleurs_souhaitees: p.colors, inspiration: p.inspiration, fonctions: p.features,
      domaine: p.domain, langue_echanges: p.client?.language, formule: p.plan,
      regles: 'Textes vrais et vérifiables (aucun avis inventé). Heures au format 08:00-12:00, 13:00-18:00 ; jour vide = fermé.',
    },
  };
  await mkdir(join(target, 'photos'), { recursive: true });
  await writeFile(join(target, 'site.json'), JSON.stringify(site, null, 2) + '\n', 'utf8');
  console.log(green(`✓ clients/${slug}/site.json créé`) + ` (${p.plan}, thème ${p.theme}, ${langs.join(' + ')}, ${pages.length} pages)`);
  console.log(`  1. Dépose les photos dans clients/${slug}/photos/ (hero.jpg, about.jpg, puis la galerie).`);
  console.log(`  2. Remplace chaque TODO dans site.json, dans toutes les langues.`);
  console.log(`  3. npm run site -- build ${slug}`);
}

// ---------------------------------------------------------------- photos
async function photos(slug) {
  const base = dir(slug);
  const src = join(base, 'photos');
  const out = join(base, 'public', 'img');
  await mkdir(out, { recursive: true });
  const site = await readSite(slug);
  const manifestPath = join(base, 'images.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : {};
  let sharp;
  try { sharp = (await import('sharp')).default; } catch { die('Le module « sharp » est introuvable (npm install).'); }
  const files = existsSync(src) ? (await readdir(src)).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)) : [];
  let made = 0;
  for (const f of files) {
    const name = basename(f, extname(f)).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    const from = join(src, f);
    const big = join(out, `${name}.webp`);
    if (existsSync(big) && manifest[name]?.mw && (await stat(big)).mtimeMs >= (await stat(from)).mtimeMs) continue;
    // 3 widths: phones (640), tablets and half-width blocks (1024), big screens (1600)
    const a = await sharp(from).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 64, effort: 6 }).toFile(big);
    const m = await sharp(from).rotate().resize({ width: 1024, withoutEnlargement: true }).webp({ quality: 66, effort: 6 }).toFile(join(out, `${name}-md.webp`));
    const b = await sharp(from).rotate().resize({ width: 640, withoutEnlargement: true }).webp({ quality: 68, effort: 6 }).toFile(join(out, `${name}-sm.webp`));
    manifest[name] = { w: a.width, h: a.height, mw: m.width, sw: b.width };
    made++;
    console.log(`  ${f} → ${Math.round(b.size / 1024)} / ${Math.round(m.size / 1024)} / ${Math.round(a.size / 1024)} Ko (640 / 1024 / 1600 px)`);
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  // favicon: the first letter of the name on the accent colour
  const letter = (site.brand?.name || '?').trim().charAt(0).toUpperCase().replace(/[<&>"]/g, '');
  const accent = /^#[0-9a-f]{3,6}$/i.test(site.colors?.accent || '') ? site.colors.accent : ACCENT[site.theme] || '#333';
  const font = site.theme === 'chene' ? 'Arial,sans-serif' : 'Georgia,serif';
  await writeFile(join(base, 'public', 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${site.theme === 'chene' ? 6 : 16}" fill="${accent}"/><text x="16" y="22" font-size="17" font-weight="700" text-anchor="middle" fill="#fff" font-family="${font}">${letter}</text></svg>\n`, 'utf8');
  console.log(green(`✓ Photos : ${made} optimisée(s), ${Object.keys(manifest).length} au total`));
  return manifest;
}

// ---------------------------------------------------------------- check (content)
function luminance(hex) {
  const c = hex.replace('#', '');
  const n = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const TRANSLATABLE = new Set(['title', 'text', 'intro', 'desc', 'label', 'kicker', 'tagline', 'description', 'q', 'a', 'note', 'role', 'image_alt', 'alt', 'value', 'unit', 'time', 'tag', 'badge']);
const PLAIN_OK = /^(brand\.name|team\.\d+\.name|reviews\.items\.\d+\.author|.*\.price|.*\.href|.*\.src|.*\.image|.*\.date|brief\..*)$/;

async function check(slug, { strict = false, quiet = false } = {}) {
  const site = await readSite(slug);
  const errors = [], warnings = [];
  const langs = site.languages || [];
  const manifest = existsSync(join(dir(slug), 'images.json')) ? JSON.parse(await readFile(join(dir(slug), 'images.json'), 'utf8')) : {};

  if (!['lumen', 'nacre', 'chene'].includes(site.theme)) errors.push(`Thème inconnu : ${site.theme}`);
  if (!MAX_PAGES[site.plan]) errors.push(`Formule inconnue : ${site.plan}`);
  if (!langs.length || langs.some((l) => !['fr', 'nl', 'en', 'es', 'pt', 'it'].includes(l))) errors.push(`Langues invalides : ${JSON.stringify(langs)}`);
  const bad = (site.pages || []).filter((p) => !PAGE_IDS.includes(p));
  if (bad.length) errors.push(`Pages inconnues : ${bad.join(', ')} (possibles : ${PAGE_IDS.join(', ')})`);
  const extraPages = site.plan === 'quartz' ? [] : site.extra_pages || [];
  if (site.plan === 'quartz' && (site.extra_pages || []).length) warnings.push('extra_pages est ignoré en Quartz (5 pages standard au maximum).');
  const total = (site.pages || []).length + extraPages.length;
  if (total > (MAX_PAGES[site.plan] || 5)) errors.push(`${total} pages pour la formule ${site.plan} (maximum ${MAX_PAGES[site.plan]}).`);
  const keys = new Set();
  for (const [i, x] of extraPages.entries()) {
    if (!/^[a-z0-9-]+$/.test(x.key || '')) errors.push(`extra_pages.${i}.key « ${x.key} » : lettres minuscules, chiffres, tirets.`);
    if (keys.has(x.key)) errors.push(`extra_pages : la clé « ${x.key} » est utilisée deux fois.`);
    keys.add(x.key);
    if (!(x.sections || []).length) errors.push(`extra_pages.${i} (« ${x.key} ») n'a aucune section.`);
    for (const l of langs) {
      const slug = (typeof x.slug === 'string' ? x.slug : x.slug?.[l] || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (FIXED_SLUGS.has(slug)) errors.push(`extra_pages.${i}.slug (${l}) « ${slug} » est déjà l'adresse d'une page standard.`);
    }
  }
  if ((site.pages || []).includes('boutique')) {
    if (site.plan !== 'diamant') errors.push('La boutique est réservée à la formule Diamant.');
    if (!(site.shop?.items || []).length) errors.push('Page Boutique choisie mais aucun produit dans shop.items.');
  }
  for (const [i, it] of (site.shop?.items || []).entries()) {
    if (!/^https:\/\//.test(it.buy_url || '')) errors.push(`shop.items.${i}.buy_url : lien de paiement https:// obligatoire (lien de paiement Stripe du client).`);
    if (!it.price) errors.push(`shop.items.${i}.price : prix manquant.`);
  }
  if (site.plan !== 'diamant' && (site.ticker || []).length) warnings.push('ticker est ignoré hors Diamant.');
  if (site.design?.scene && !['shards', 'orbs', 'waves', 'none'].includes(site.design.scene)) errors.push(`design.scene « ${site.design.scene} » : shards, orbs, waves ou none.`);
  if (site.design?.scene && site.plan !== 'diamant') warnings.push('design.scene (3D) est ignoré hors Diamant.');
  if (!site.brand?.name) errors.push('brand.name est vide.');
  const bad2 = (site.pages || []).filter((x) => x.startsWith('x:'));
  if (bad2.length) errors.push('Les pages sur mesure se déclarent dans extra_pages, pas dans pages.');
  if (!site.brand?.phone && !site.brand?.email) errors.push('Ni téléphone ni e-mail : le visiteur ne peut pas joindre le client.');
  if (!site.brand?.address) warnings.push('Adresse vide : utile pour Google (référencement local).');
  if (!site.brand?.company_number) warnings.push('Numéro d\'entreprise (BCE) vide : obligatoire sur le site d\'une entreprise belge.');
  if (!site.project_id) warnings.push('project_id vide : le formulaire de contact ne saura pas à qui envoyer les messages.');
  if (site.status === 'live' && !site.site_url) errors.push('status « live » sans site_url.');
  if (site.brand?.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(site.brand.email)) errors.push(`E-mail invalide : ${site.brand.email}`);
  if (site.colors?.accent && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(site.colors.accent)) errors.push(`Couleur invalide : ${site.colors.accent} (format #rrggbb).`);
  for (const [d, v] of Object.entries(site.hours || {})) {
    if (d === 'note' || !v) continue;
    if (!/^\d{1,2}:\d{2}-\d{1,2}:\d{2}(,\s*\d{1,2}:\d{2}-\d{1,2}:\d{2})*$/.test(v)) errors.push(`Horaire ${d} « ${v} » : format attendu 08:00-12:00, 13:00-18:00 (vide = fermé).`);
  }
  // design made for the client (Opale and Diamant only)
  const d = site.design;
  const hex = (v) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v || '');
  if (d && site.plan === 'quartz' && (d.hero || d.shape || d.font || Object.keys(d.palette || {}).length)) warnings.push('« design » est ignoré en Quartz (design adapté du modèle, seule la couleur d\'accent change).');
  if (d && site.plan !== 'quartz') {
    if (d.hero && !['split', 'bleed', 'center'].includes(d.hero)) errors.push(`design.hero « ${d.hero} » : split, bleed ou center.`);
    if (d.shape && !['square', 'soft', 'round'].includes(d.shape)) errors.push(`design.shape « ${d.shape} » : square, soft ou round.`);
    if (d.font && !['fraunces', 'cormorant', 'archivo'].includes(d.font)) errors.push(`design.font « ${d.font} » : fraunces, cormorant ou archivo.`);
    for (const [k, v] of Object.entries(d.palette || {})) {
      if (!['bg', 'bg2', 'ink', 'ink2', 'muted', 'line', 'dark', 'accent2'].includes(k)) errors.push(`design.palette.${k} : clé inconnue.`);
      else if (!hex(v)) errors.push(`design.palette.${k} « ${v} » : format #rrggbb.`);
    }
    // readability of the client's own colours (WCAG AA: 4.5:1 for text)
    const p = d.palette || {};
    const pairs = [['ink', 'bg', 'texte sur le fond'], ['ink', 'bg2', 'texte sur le fond secondaire'], ['ink2', 'bg', 'texte secondaire sur le fond'], ['muted', 'bg', 'texte discret sur le fond']];
    for (const [a, b, label] of pairs) if (hex(p[a]) && hex(p[b]) && contrast(p[a], p[b]) < 4.5) errors.push(`Contraste trop faible (${contrast(p[a], p[b]).toFixed(1)}:1, minimum 4,5) : ${label} (design.palette.${a} / ${b}).`);
    if (hex(p.dark) && contrast(p.dark, '#ffffff') < 7) warnings.push(`design.palette.dark ${p.dark} est clair : les bandes sombres (horaires, pied de page) seront peu lisibles.`);
  }
  for (const k of ['maps_embed', 'booking_embed']) {
    const v = site.brand?.[k];
    if (!v) continue;
    if (!/^https:\/\//.test(v)) errors.push(`brand.${k} doit commencer par https://`);
    if (site.plan === 'quartz') warnings.push(`brand.${k} est ignoré en Quartz (aucun script) : mets plutôt un lien (maps_url, booking_url).`);
  }
  if ((site.pages || []).includes('galerie') && !(site.gallery?.images || []).length) errors.push('Page Galerie choisie mais aucune photo dans gallery.images.');
  if ((site.pages || []).includes('avis') && !(site.reviews?.items || []).length) errors.push('Page Avis choisie mais aucun avis.');

  // every text: no TODO left, present in every language, photos that exist
  const walk = (v, path) => {
    if (path.startsWith('brief') || path.startsWith('$comment')) return;
    if (typeof v === 'string') {
      if (/TODO/.test(v)) errors.push(`À écrire : ${path}`);
      const key = path.split('.').pop();
      if (langs.length > 1 && TRANSLATABLE.has(key) && /[a-zà-ÿ]{3,}\s+[a-zà-ÿ]{3,}/i.test(v) && !PLAIN_OK.test(path)) warnings.push(`Texte non traduit (même texte dans toutes les langues) : ${path}`);
      if ((key === 'image' || key === 'src' || key === 'logo') && v && !manifest[v]) errors.push(`Photo introuvable « ${v} » (${path}) : ajoute clients/${slug}/photos/${v}.jpg puis relance.`);
      return;
    }
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}.${i}`));
    if (v && typeof v === 'object') {
      const keys = Object.keys(v);
      const isText = keys.length && keys.every((k) => ['fr', 'nl', 'en', 'es', 'pt', 'it'].includes(k));
      if (isText) {
        for (const l of langs) {
          if (!v[l]) errors.push(`Traduction manquante (${l}) : ${path}`);
          else if (/TODO/.test(v[l])) errors.push(`À écrire (${l}) : ${path}`);
        }
        return;
      }
      for (const k of keys) walk(v[k], path ? `${path}.${k}` : k);
    }
  };
  walk(site, '');
  // alt texts of photos
  for (const [i, g] of (site.gallery?.images || []).entries()) if (!g.alt) errors.push(`Texte alternatif manquant : gallery.images.${i}.alt`);
  if (site.hero?.image && !site.hero.image_alt) errors.push('Texte alternatif manquant : hero.image_alt');

  if (!quiet) {
    console.log(bold(`\nContrôle du contenu — clients/${slug}`));
    for (const e of errors) console.log(red(`  ✗ ${e}`));
    for (const w of warnings) console.log(yellow(`  ! ${w}`));
    if (!errors.length) console.log(green(`  ✓ Contenu complet (${langs.join(' + ')}, ${site.pages.length + (site.plan === 'quartz' ? 0 : (site.extra_pages || []).length)} pages)${warnings.length ? `, ${warnings.length} remarque(s)` : ''}`));
  }
  if (strict && (errors.length || warnings.length)) process.exitCode = 1;
  return { errors, warnings, site };
}

// ---------------------------------------------------------------- quality of the built site
async function* files(d) {
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) yield* files(p); else yield p;
  }
}
async function audit(slug, site) {
  const dist = join(dir(slug), 'dist');
  const budget = BUDGET[site.plan] || BUDGET.quartz;
  const problems = [];
  const size = async (p) => (existsSync(p) ? (await stat(p)).size : 0);
  const local = (u) => join(dist, decodeURIComponent(u.split('#')[0].split('?')[0]));
  let jsBytes = 0, inlineMax = 0, pages = 0, heaviest = { kb: 0, page: '' };
  for await (const f of files(dist)) if (f.endsWith('.js')) jsBytes += (await stat(f)).size;
  for await (const f of files(dist)) {
    if (!f.endsWith('.html')) continue;
    pages++;
    const html = await readFile(f, 'utf8');
    const page = '/' + relative(dist, f).replace(/\\/g, '/').replace(/index\.html$/, '');
    if (/<script[^>]+src=["']https?:/i.test(html)) problems.push(`${page} : script externe (interdit, ralentit le site).`);
    if (/<iframe/i.test(html)) problems.push(`${page} : iframe chargée d'office (carte ou vidéo à charger au clic).`);
    // weight of the page on a computer: HTML + biggest photos + preloaded fonts
    // scripts written inside the page count in the JavaScript budget too (not the Google data block)
    const inline = [...html.matchAll(/<script(?![^>]*application\/ld\+json)(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].reduce((n, m) => n + Buffer.byteLength(m[1]), 0);
    if (inline > inlineMax) inlineMax = inline;
    let bytes = Buffer.byteLength(html);
    const srcs = new Set([...html.matchAll(/<img[^>]+src="(\/[^"]+)"/g)].map((m) => m[1]));
    const fonts = new Set([...html.matchAll(/rel="preload" href="(\/[^"]+)"/g)].map((m) => m[1]));
    for (const u of [...srcs, ...fonts]) bytes += await size(local(u));
    const kb = Math.round(bytes / 1024);
    if (kb > heaviest.kb) heaviest = { kb, page };
    if (kb > budget.pageKB) problems.push(`${page} pèse ${kb} Ko (maximum ${budget.pageKB} Ko pour ${site.plan}) : moins de photos ou des photos plus légères.`);
    // links to pages of the site that do not exist
    for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) {
      const u = m[1];
      if (u.startsWith('//')) continue;
      const target = u.endsWith('/') ? local(u + 'index.html') : local(u);
      if (!existsSync(target) && !existsSync(join(target, 'index.html'))) problems.push(`${page} : lien cassé vers ${u}`);
    }
    for (const u of srcs) if (!existsSync(local(u))) problems.push(`${page} : photo absente ${u}`);
    if (!/<h1[\s>]/.test(html)) problems.push(`${page} : pas de titre principal (h1).`);
    if (/\[object Object\]|>undefined<|>null</.test(html)) problems.push(`${page} : une valeur mal écrite s'affiche (« [object Object] » ou « undefined ») : vérifie le format dans site.json.`);
    if (/<img(?![^>]*\balt=)[^>]*>/i.test(html)) problems.push(`${page} : photo sans texte alternatif.`);
  }
  const jsKB = Math.round((jsBytes + inlineMax) / 1024 * 10) / 10;
  if (site.plan === 'quartz' && jsBytes + inlineMax > 0) problems.push('Quartz doit rester sans aucun script.');
  if (jsKB > budget.jsKB) problems.push(`JavaScript : ${jsKB} Ko (maximum ${budget.jsKB} Ko pour ${site.plan}).`);
  const unique = [...new Set(problems)];
  console.log(bold(`\nContrôle du site construit — ${pages} pages`));
  console.log(`  Page la plus lourde : ${heaviest.page} ${heaviest.kb} Ko (maximum ${budget.pageKB}) · JavaScript : ${jsKB} Ko (maximum ${budget.jsKB})`);
  for (const p of unique) console.log(red(`  ✗ ${p}`));
  if (!unique.length) console.log(green('  ✓ Poids, liens, photos, titres et scripts conformes'));
  console.log(`  Dernière étape avant validation : le score PageSpeed mobile ≥ 90 (bouton « ⚡ Mesurer » du dossier, une fois en ligne).`);
  return unique;
}

// ---------------------------------------------------------------- commands
const slug = args[0];
switch (cmd) {
  case 'init': await init(args[0]); break;
  case 'photos': await photos(slug); break;
  case 'check': { const r = await check(slug, { strict: flags.has('--strict') }); if (r.errors.length) process.exitCode = 1; break; }
  case 'dev': await photos(slug); await check(slug); await astro(slug, 'dev'); break;
  case 'preview': await astro(slug, 'preview'); break;
  case 'build': {
    await photos(slug);
    const { errors, site } = await check(slug, { strict: flags.has('--strict') });
    if (errors.length && flags.has('--strict')) die('Contenu incomplet : rien n\'est construit (sans --strict, le brouillon se construit quand même).');
    await astro(slug, 'build');
    const problems = await audit(slug, site);
    if (problems.length || errors.length) process.exitCode = 1;
    console.log(problems.length || errors.length ? yellow(`\nÀ corriger avant de rendre le site.`) : green(`\n✓ Prêt : clients/${slug}/dist`));
    break;
  }
  case 'deploy': {
    const d = join(dir(slug), 'dist');
    if (!existsSync(d)) die('Construis d\'abord le site (build).');
    const name = flagValue('--name') || `ocs-${slug}`.slice(0, 58);
    await run(join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), ['pages', 'deploy', d, '--project-name', name, '--branch', 'main', '--commit-dirty=true']);
    break;
  }
  case 'submit': {
    const [task, link, ...summary] = args;
    if (!task || !/^https:\/\//.test(link || '')) die('Usage : submit <task-id> <https://…> [résumé]');
    const { url, token } = studio();
    const r = await fetch(`${url}/api/agent/jobs/${task}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'result', url: link, summary: summary.join(' ') || 'Site construit avec le kit, contrôles passés.', agent: 'Développeur' }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) die(out.error || `refusé (${r.status})`);
    console.log(green('✓ Rendu : la fiche est dans ta boîte de validation.'));
    break;
  }
  default:
    console.log('Commandes : init <projet> · photos <slug> · check <slug> · dev <slug> · build <slug> · deploy <slug> · submit <tâche> <url>');
}
