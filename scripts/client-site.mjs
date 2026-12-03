// Client-site factory. One folder per client in clients/<slug>/ (content, photos, built site),
// one shared design in client-kit/. Commands (npm run site -- <command> …):
//
//   init <project-or-task-id>    write a complete first draft clients/<slug>/site.json from the order (agent API)
//                                options: --slug x --city x --phone x --email x --address x --force
//   photos <slug>                photos/*.jpg|png|webp (+ logo.svg) → public/img/*.webp (3 sizes) + images.json + favicon
//   check <slug> [--strict]      content check; --strict refuses anything that blocks the delivery
//   dev <slug>                   live preview on http://127.0.0.1:4330
//   preview <slug>               serve the built site (clients/<slug>/dist) on http://127.0.0.1:4330
//   build <slug> [--draft]       photos + check --strict + build + quality check of the built site
//                                --draft builds an unfinished draft anyway (never for a delivery)
//                                --base /path/ builds the site in a sub-folder (OCS_BASE)
//   demos                        build the 3 studio demos under /realisations/<slug>/ and copy them to public/realisations/
//   deploy <slug> [--name x]     publish clients/<slug>/dist on Cloudflare Pages (wrangler login needed)
//   submit <task-id> <url> [txt] hand the result to the studio (it goes to the founder's validation box)
//   push <slug>                  send site.json and photos/ to the studio (refused if the client changed it since)
//   pull <slug> [--project id]   get the studio's content and photos (creates the folder on the first pull)
//   ci <publication-id>          one publication of the studio queue: pull, build (or the offline page), deploy
//                                (when CLOUDFLARE_API_TOKEN is set), export copy, report. --mode offline|publish
//                                forces the mode (local test). Run by .github/workflows/publish-site.yml.
//   publish                      run « ci » for every publication left « local » (no GitHub: the PC does it)
import { readFile, writeFile, mkdir, readdir, stat, rm, cp } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, extname, basename, dirname, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkSite, deliverable, fichesOf, MAX_PAGES } from './lib/completeness.mjs';
import { buildDraft, ACCENT } from './content/index.mjs';
import { writeOffline } from './offline-page.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLIENTS = join(ROOT, 'clients');
const DEMOS = ['exemple-lumen', 'exemple-nacre', 'exemple-chene'];
const [, , cmd, ...rest] = process.argv;
const VALUE_FLAGS = ['--slug', '--city', '--phone', '--email', '--address', '--name', '--base', '--project', '--mode'];
const flags = new Set(rest.filter((a) => a.startsWith('--')));
const args = rest.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(rest[i - 1]));
const flagValue = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };

// same budget as src/lib/quality.ts (what the agents receive)
const BUDGET = { quartz: { pageKB: 900, jsKB: 60 }, opale: { pageKB: 1200, jsKB: 90 }, diamant: { pageKB: 1800, jsKB: 650 } };

const red = (s) => `\x1b[31m${s}\x1b[0m`, green = (s) => `\x1b[32m${s}\x1b[0m`, yellow = (s) => `\x1b[33m${s}\x1b[0m`, bold = (s) => `\x1b[1m${s}\x1b[0m`, dim = (s) => `\x1b[2m${s}\x1b[0m`;
// « ci » runs several steps and reports a failure to the studio instead of quitting: die() throws there, and the
// output is kept (the last lines go with the failure report)
let inCi = false;
const tail = [];
const keep = (chunk) => {
  for (const line of String(chunk).replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/)) if (line.trim()) tail.push(line);
  if (tail.length > 200) tail.splice(0, tail.length - 200);
};
const die = (msg) => {
  if (inCi) throw new Error(msg);
  console.error(red(`✗ ${msg}`));
  process.exit(1);
};
const dir = (slug) => {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) die('Indiquez le dossier du client (lettres minuscules, chiffres, tirets).');
  return join(CLIENTS, slug);
};
const readSite = async (slug) => {
  const p = join(dir(slug), 'site.json');
  if (!existsSync(p)) die(`Introuvable : clients/${slug}/site.json (commencez par « init »).`);
  try { return JSON.parse(await readFile(p, 'utf8')); } catch (e) { die(`site.json n'est pas un JSON valide : ${e.message}`); }
};
/** "/realisations/exemple-lumen/" (or "/" for a site at the root of its domain). */
const normBase = (b) => {
  const s = String(b || '/').trim();
  if (!/^\/[a-z0-9/_-]*$/i.test(s)) die(`Base invalide « ${s} » (exemple : /realisations/mon-client/).`);
  return s.endsWith('/') ? s : `${s}/`;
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
  if (!token) die('Jeton d\'agent introuvable : AGENT_TOKEN (variable d\'environnement ou .dev.vars), ou le jeton de l\'agent créé dans /admin/agents.');
  return { url, token };
}

/** Runs a program (node scripts by default); in « ci » its output is shown and kept. Resolves with that output. */
const runProgram = (bin, argv, { env = {}, cwd = ROOT, node = true } = {}) => new Promise((resolve, reject) => {
  const child = spawn(node ? process.execPath : bin, node ? [bin, ...argv] : argv, { cwd, stdio: inCi ? ['ignore', 'pipe', 'pipe'] : 'inherit', env: { ...process.env, ...env } });
  let out = '';
  const take = (stream, to) => stream?.on('data', (d) => { out += d; keep(d); to.write(d); });
  take(child.stdout, process.stdout);
  take(child.stderr, process.stderr);
  child.on('error', reject);
  child.on('exit', (code) => (code === 0 ? resolve(out) : reject(Object.assign(new Error(`${basename(bin)} : code ${code}`), { output: out }))));
});
const run = (bin, argv, env = {}) => runProgram(bin, argv, { env });
const astro = (slug, what, base) => run(join(ROOT, 'node_modules', 'astro', 'astro.js'), [what, '--root', 'client-kit'], { OCS_CLIENT: slug, OCS_BASE: base || '' });

const slugify = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'client';

// ---------------------------------------------------------------- init
async function init(id) {
  if (!id) die('Indiquez l\'identifiant du projet (pr_…) ou de la tâche (t_…), visible dans le dossier de l\'espace studio.');
  const { url, token } = studio();
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  let res;
  try { res = await fetch(`${url}/api/agent/jobs`, auth); }
  catch { die(`Le studio ne répond pas sur ${url} (lancez « npm run dev » ou réglez OCS_STUDIO).`); }
  if (!res.ok) die(`Le studio refuse l'accès (${res.status}). Vérifiez le jeton d'agent.`);
  const { jobs } = await res.json();
  const job = jobs.find((j) => j.id === id || j.project?.id === id);
  if (!job?.project) die(`Aucune tâche visible pour « ${id} » (déjà rendue, ou attribuée à un autre agent).`);
  const p = job.project;
  const company = p.client?.company || p.client?.name || 'Client';
  const slug = flagValue('--slug') || slugify(company);
  const target = dir(slug);
  if (existsSync(join(target, 'site.json')) && !flags.has('--force')) die(`clients/${slug}/site.json existe déjà (ajoutez --force pour l'écraser).`);
  await mkdir(join(target, 'photos'), { recursive: true });

  // the logo sent with the order joins the photos (an SVG is turned into an image, never inserted as code)
  let logo;
  if (p.logo?.url) {
    try {
      const r = await fetch(p.logo.url, auth);
      const type = (r.headers.get('content-type') || '').split(';')[0];
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[type];
      if (r.ok && ext) {
        await writeFile(join(target, 'photos', `logo.${ext}`), Buffer.from(await r.arrayBuffer()));
        logo = 'logo';
        console.log(green(`✓ Logo du client enregistré : clients/${slug}/photos/logo.${ext}`));
      } else console.log(yellow(`! Logo non récupéré (${r.status} ${type || 'type inconnu'}) : téléchargez-le depuis le dossier du projet.`));
    } catch { console.log(yellow('! Logo non récupéré : téléchargez-le depuis le dossier du projet.')); }
  }

  const { site, sector, photos: shots, translate } = buildDraft(p, {
    taskId: job.id, logo, city: flagValue('--city'), phone: flagValue('--phone'), email: flagValue('--email'), address: flagValue('--address'),
  });
  await writeFile(join(target, 'site.json'), JSON.stringify(site, null, 2) + '\n', 'utf8');
  const r = checkSite(site, {});
  console.log(green(`✓ clients/${slug}/site.json : brouillon complet`) + ` (${site.plan}, thème ${site.theme}, ${site.languages.join(' + ')}, ${site.pages.length} pages, ${fichesOf(site).length} fiches services, textes « ${sector} »)`);
  console.log(bold('\nPhotos attendues') + dim(` (clients/${slug}/photos/, en .jpg ou .png)`));
  for (const s of shots) console.log(`  ${s.name}.jpg  ${dim(s.what)}`);
  console.log(bold('\nÀ faire avant la livraison'));
  console.log('  • Relire chaque texte avec le cahier des charges (brief) et l\'ajuster au client.');
  if (translate.length) console.log(`  • Traduire en ${translate.join(', ')} les textes marqués "_todo_translate", puis retirer la marque.`);
  for (const m of r.blockers.filter((x) => !/À traduire/.test(x))) console.log(`  • ${m}`);
  console.log(`\n  Puis : npm run site -- build ${slug}`);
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
  try { sharp = (await import('sharp')).default; } catch { die('Le module « sharp » est introuvable.'); }
  const files = existsSync(src) ? (await readdir(src)).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f) || /^logo\.svg$/i.test(f)) : [];
  let made = 0;
  for (const f of files) {
    const name = basename(f, extname(f)).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    const from = join(src, f);
    const big = join(out, `${name}.webp`);
    if (existsSync(big) && manifest[name]?.mw && (await stat(big)).mtimeMs >= (await stat(from)).mtimeMs) continue;
    const isLogo = name === 'logo';
    // an SVG logo is drawn into pixels: its code never reaches the site
    const input = () => sharp(from, /\.svg$/i.test(f) ? { density: 288 } : {}).rotate();
    const q = (n) => (isLogo ? { quality: 92, alphaQuality: 100, effort: 6 } : { quality: n, effort: 6 });
    // 3 widths: phones (640), tablets and half-width blocks (1024), big screens (1600)
    const a = await input().resize({ width: isLogo ? 800 : 1600, withoutEnlargement: true }).webp(q(64)).toFile(big);
    const m = await input().resize({ width: isLogo ? 400 : 1024, withoutEnlargement: true }).webp(q(66)).toFile(join(out, `${name}-md.webp`));
    const b = await input().resize({ width: isLogo ? 240 : 640, withoutEnlargement: true }).webp(q(68)).toFile(join(out, `${name}-sm.webp`));
    manifest[name] = { w: a.width, h: a.height, mw: m.width, sw: b.width };
    made++;
    console.log(`  ${f} → ${Math.round(b.size / 1024)} / ${Math.round(m.size / 1024)} / ${Math.round(a.size / 1024)} Ko`);
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  // favicon: the first letter of the name on the accent colour
  const letter = (site.brand?.name || '?').trim().charAt(0).toUpperCase().replace(/[<&>"]/g, '');
  const accent = /^#[0-9a-f]{3,6}$/i.test(site.colors?.accent || '') ? site.colors.accent : ACCENT[site.theme] || '#333';
  const serif = site.theme !== 'chene';
  const radius = { chene: 6, canopee: 10 }[site.theme] ?? 16;
  await writeFile(join(base, 'public', 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${radius}" fill="${accent}"/><text x="16" y="22" font-size="17" font-weight="700" text-anchor="middle" fill="#fff" font-family="${serif ? 'Georgia,serif' : 'Arial,sans-serif'}">${letter}</text></svg>\n`, 'utf8');
  console.log(green(`✓ Photos : ${made} optimisée(s), ${Object.keys(manifest).length} au total`));
  return manifest;
}

// ---------------------------------------------------------------- check (content)
async function check(slug, { strict = false, quiet = false } = {}) {
  const site = await readSite(slug);
  const manifestPath = join(dir(slug), 'images.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : {};
  const r = checkSite(site, { manifest, slug });
  if (!quiet) {
    const langs = site.languages || [];
    const total = (site.pages || []).length + (site.plan === 'quartz' ? 0 : (site.extra_pages || []).length);
    console.log(bold(`\nContrôle du contenu · clients/${slug}`) + dim(` (${site.plan}, ${langs.join(' + ')}, ${total}/${MAX_PAGES[site.plan] ?? '?'} pages, ${fichesOf(site).length} fiches)`));
    for (const e of r.errors) console.log(red(`  ✗ ${e}`));
    if (r.blockers.length) console.log((strict ? red : yellow)(`  ${strict ? 'Bloque la livraison' : 'Avant la livraison'} :`));
    for (const e of r.blockers) console.log((strict ? red : yellow)(`  ${strict ? '✗' : '•'} ${e}`));
    for (const w of r.warnings) console.log(dim(`  ! ${w}`));
    if (deliverable(r)) console.log(green(`  ✓ Contenu complet, prêt à livrer${r.warnings.length ? ` (${r.warnings.length} remarque(s))` : ''}`));
  }
  return { ...r, site };
}

// ---------------------------------------------------------------- quality of the built site
async function* files(d) {
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) yield* files(p); else yield p;
  }
}
async function audit(slug, site, base = '/') {
  const dist = join(dir(slug), 'dist');
  const budget = BUDGET[site.plan] || BUDGET.quartz;
  const problems = [];
  const size = async (p) => (existsSync(p) ? (await stat(p)).size : 0);
  // "/realisations/x/img/a.webp" → dist/img/a.webp ; addresses outside the site are not checked here
  const inSite = (u) => u.startsWith(base) || `${u}/` === base;
  const local = (u) => join(dist, decodeURIComponent(u.slice(base.length - 1).split('#')[0].split('?')[0]));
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
    const srcs = new Set([...html.matchAll(/<img[^>]+src="(\/[^"]+)"/g)].map((m) => m[1]).filter(inSite));
    const fonts = new Set([...html.matchAll(/rel="preload" href="(\/[^"]+)"/g)].map((m) => m[1]).filter(inSite));
    for (const u of [...srcs, ...fonts]) bytes += await size(local(u));
    const kb = Math.round(bytes / 1024);
    if (kb > heaviest.kb) heaviest = { kb, page };
    if (kb > budget.pageKB) problems.push(`${page} pèse ${kb} Ko (maximum ${budget.pageKB} Ko pour ${site.plan}) : moins de photos ou des photos plus légères.`);
    // links to pages of the site that do not exist
    for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) {
      const u = m[1];
      if (u.startsWith('//') || !inSite(u)) continue;
      const target = u.endsWith('/') ? local(u + 'index.html') : local(u);
      if (!existsSync(target) && !existsSync(join(target, 'index.html'))) problems.push(`${page} : lien cassé vers ${u}`);
    }
    for (const u of srcs) if (!existsSync(local(u))) problems.push(`${page} : photo absente ${u}`);
    if (!/<h1[\s>]/.test(html)) problems.push(`${page} : pas de titre principal (h1).`);
    if (/\[object Object\]|>undefined<|>null<|_todo_translate/.test(html)) problems.push(`${page} : une valeur mal écrite s'affiche (« [object Object] », « undefined »…) : vérifiez le format dans site.json.`);
    if (/<img(?![^>]*\balt(?:=|[\s/>]))[^>]*>/i.test(html)) problems.push(`${page} : photo sans texte alternatif.`);
  }
  // Diamant: the mist intro is part of the offer
  if (site.plan === 'diamant') {
    const home = join(dist, 'index.html');
    if (!existsSync(home) || !/class="mist-veil/.test(await readFile(home, 'utf8'))) problems.push('Diamant : l\'entrée en brume manque sur l\'accueil.');
  }
  const jsKB = Math.round((jsBytes + inlineMax) / 1024 * 10) / 10;
  if (site.plan === 'quartz' && jsBytes + inlineMax > 0) problems.push('Quartz doit rester sans aucun script.');
  if (jsKB > budget.jsKB) problems.push(`JavaScript : ${jsKB} Ko (maximum ${budget.jsKB} Ko pour ${site.plan}).`);
  const unique = [...new Set(problems)];
  console.log(bold(`\nContrôle du site construit · ${pages} pages`));
  console.log(`  Page la plus lourde : ${heaviest.page} ${heaviest.kb} Ko (maximum ${budget.pageKB}) · JavaScript : ${jsKB} Ko (maximum ${budget.jsKB})`);
  for (const p of unique) console.log(red(`  ✗ ${p}`));
  if (!unique.length) console.log(green('  ✓ Poids, liens, photos, titres et scripts conformes'));
  return unique;
}

async function build(slug, { draft = false, base = '/' } = {}) {
  await photos(slug);
  const r = await check(slug, { strict: !draft });
  if (r.errors.length) die('Le contenu a des erreurs : rien n\'est construit.');
  if (r.blockers.length && !draft) die('Contenu incomplet : rien n\'est construit. Complétez ce qui est listé, ou construisez un brouillon avec --draft (jamais pour une livraison).');
  await astro(slug, 'build', base);
  const problems = await audit(slug, r.site, base);
  const ok = !problems.length && deliverable(r);
  if (!ok) process.exitCode = 1;
  console.log(ok ? green(`\n✓ Prêt : clients/${slug}/dist${base !== '/' ? ` (servi sous ${base})` : ''}`) : yellow(draft ? '\nBrouillon construit : à compléter avant de rendre le site.' : '\nÀ corriger avant de rendre le site.'));
  console.log(dim('  Dernière étape avant validation : le score PageSpeed mobile ≥ 90 (bouton « Mesurer » du dossier, une fois en ligne).'));
  return ok;
}

// ---------------------------------------------------------------- push / pull (the content lives at the studio)
// After the delivery the client edits part of the content from its space: the studio keeps the reference copy
// (site.json + photos, with a version). pull before touching a site, push after. clients/<slug>/.version holds
// the version the local copy is based on; a push from an older version is refused, nothing is overwritten.
const versionPath = (slug) => join(dir(slug), '.version');
function readVersion(slug) {
  const p = versionPath(slug);
  if (!existsSync(p)) return null;
  const v = Number(readFileSync(p, 'utf8').trim());
  return Number.isInteger(v) && v > 0 ? v : null;
}
// same rule as src/lib/siteContent.ts (isPhotoName)
const PHOTO_OK = (n) => /^[a-z0-9][a-z0-9-]{0,60}\.(jpe?g|png|webp)$/.test(n) || n === 'logo.svg';
const PHOTO_TYPE = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml' };
/** « Photo Vitrine.JPG » → « photo-vitrine.jpg », the name the studio stores. */
const storedName = (f) => {
  const ext = extname(f).slice(1).toLowerCase();
  const name = basename(f, extname(f)).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${name}.${ext}`;
};

async function push(slug) {
  const site = await readSite(slug);
  const id = String(site.project_id || '');
  if (!/^pr_[a-z0-9]+$/.test(id)) die(`clients/${slug}/site.json n'a pas de « project_id » valide : ajoutez l'id du projet (fiche de la commande dans /admin/clients).`);
  const { url, token } = studio();
  const auth = { Authorization: `Bearer ${token}` };
  const version = readVersion(slug);
  let res;
  try {
    res = await fetch(`${url}/api/agent/site/${id}`, { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ slug, version, site }) });
  } catch { die(`Studio injoignable (${url}).`); }
  const out = await res.json().catch(() => ({}));
  if (res.status === 409) die(`Le client a modifié son contenu (version ${out.current} au studio, la vôtre : ${version ?? 'aucune'}) : lancez « pull ${slug} » d'abord.`);
  if (!res.ok) die(out.error || `refusé (${res.status})`);
  await writeFile(versionPath(slug), `${out.version}\n`, 'utf8');
  const src = join(dir(slug), 'photos');
  let sent = 0;
  for (const f of existsSync(src) ? await readdir(src) : []) {
    const name = storedName(f);
    if (!PHOTO_OK(name)) { console.log(yellow(`  ${f} : nom ou format refusé (jpg, png, webp, ou logo.svg), photo non envoyée`)); continue; }
    const r = await fetch(`${url}/api/agent/site/${id}/photo/${name}`, { method: 'PUT', headers: { ...auth, 'Content-Type': PHOTO_TYPE[extname(name).slice(1)] }, body: await readFile(join(src, f)) });
    if (!r.ok) { const e = await r.json().catch(() => ({})); console.log(yellow(`  ${f} : ${e.error || `refusée (${r.status})`}`)); continue; }
    sent++;
  }
  console.log(green(`✓ Envoyé au studio : version ${out.version}, ${sent} photo(s)`));
}

async function pull(slug, projectId) {
  const base = dir(slug);
  const local = existsSync(join(base, 'site.json')) ? await readSite(slug) : null;
  const id = String(projectId || flagValue('--project') || local?.project_id || '');
  if (!/^pr_[a-z0-9]+$/.test(id)) die(`Indiquez le projet : pull ${slug} --project <id> (l'id est dans la fiche de la commande, /admin/clients).`);
  const { url, token } = studio();
  const auth = { Authorization: `Bearer ${token}` };
  let res;
  try { res = await fetch(`${url}/api/agent/site/${id}`, { headers: auth }); } catch { die(`Studio injoignable (${url}).`); }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) die(out.error || `refusé (${res.status})`);
  if (out.slug && out.slug !== slug) die(`Ce projet est enregistré au studio sous le dossier « ${out.slug} » : lancez « pull ${out.slug} ».`);
  const site = { ...out.site, project_id: id };
  await mkdir(join(base, 'photos'), { recursive: true });
  // local changes that never reached the studio are kept aside, never lost
  if (local && JSON.stringify(local) !== JSON.stringify(site)) {
    await writeFile(join(base, 'site.local.json'), JSON.stringify(local, null, 2) + '\n', 'utf8');
    console.log(yellow('  Votre site.json local était différent : il est gardé dans site.local.json.'));
  }
  await writeFile(join(base, 'site.json'), JSON.stringify(site, null, 2) + '\n', 'utf8');
  let got = 0;
  for (const name of out.photos || []) {
    if (!PHOTO_OK(name)) continue;
    const r = await fetch(`${url}/api/agent/site/${id}/photo/${name}`, { headers: auth });
    if (!r.ok) { console.log(yellow(`  ${name} : téléchargement refusé (${r.status})`)); continue; }
    await writeFile(join(base, 'photos', name), new Uint8Array(await r.arrayBuffer()));
    got++;
  }
  await writeFile(versionPath(slug), `${out.version}\n`, 'utf8');
  console.log(green(`✓ Récupéré du studio : version ${out.version}, ${got} photo(s) dans clients/${slug}/`));
  return { version: Number(out.version), site };
}

// ---------------------------------------------------------------- ci / publish (the studio's publication queue)
// A publication: pull the content, build it (or the offline page), put it online, keep a copy, report.
const PUB_ID = /^pub_[a-z0-9]+$/;
const ZIP_MAX = 25 * 1024 * 1024; // same limit as the export route (src/lib/siteContent.ts, EXPORT_MAX)

async function deployDist(slug) {
  const d = join(dir(slug), 'dist');
  if (!process.env.CLOUDFLARE_API_TOKEN) { console.log(yellow('  déploiement sauté (pas de jeton Cloudflare)')); return; }
  const wrangler = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const name = `ocs-${slug}`.slice(0, 58);
  try {
    await runProgram(wrangler, ['pages', 'project', 'create', name, '--production-branch', 'main']);
  } catch (e) {
    if (!/already exists/i.test(e.output || '')) throw e;
  }
  await runProgram(wrangler, ['pages', 'deploy', d, '--project-name', name, '--branch', 'main', '--commit-dirty=true']);
}

/** dist → a zip in the temp folder (tar on Windows, zip on Linux). */
async function zipDist(slug) {
  const d = join(dir(slug), 'dist');
  const file = join(tmpdir(), `ocs-${slug}-${Date.now()}.zip`);
  // Windows' own tar (bsdtar) writes zips; the GNU tar of Git Bash, often first in PATH, cannot
  const winTar = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  if (process.platform === 'win32') await runProgram(winTar, ['-a', '-cf', file, '-C', d, '.'], { node: false });
  else await runProgram('zip', ['-qr', file, '.'], { node: false, cwd: d });
  return file;
}

async function ci(pubId) {
  if (!PUB_ID.test(pubId || '')) die('Usage : ci <publication-id> (pub_…)');
  const { url, token } = studio();
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const report = async (body) => {
    const r = await fetch(`${url}/api/agent/publications/${pubId}`, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!r.ok) console.error(red(`  compte rendu refusé par le studio (${r.status})`));
  };
  let res;
  try { res = await fetch(`${url}/api/agent/publications/${pubId}`, { headers }); } catch { die(`Studio injoignable (${url}).`); }
  const pub = await res.json().catch(() => ({}));
  if (!res.ok) die(pub.error || `publication refusée (${res.status})`);
  const mode = ['offline', 'publish'].includes(flagValue('--mode')) ? flagValue('--mode') : pub.mode;
  const { GITHUB_SERVER_URL: gh, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: runId } = process.env;
  await report({ status: 'en_cours', ...(gh && repo && runId ? { run_url: `${gh}/${repo}/actions/runs/${runId}` } : {}) });
  console.log(bold(`Publication ${pubId} · ${pub.slug || '?'} · ${mode === 'offline' ? 'mise hors ligne' : 'mise en ligne'}`));

  // from here every failure is reported to the studio with the end of the output
  inCi = true;
  tail.length = 0;
  const log = console.log, err = console.error;
  console.log = (...a) => { keep(a.join(' ')); log(...a); };
  console.error = (...a) => { keep(a.join(' ')); err(...a); };
  try {
    if (!pub.slug) throw new Error('aucun contenu enregistré au studio pour ce site');
    const { version, site } = await pull(pub.slug, pub.project_id);
    if (mode === 'offline') {
      await writeOffline(join(dir(pub.slug), 'dist'), site);
      console.log(green('  page « site indisponible » écrite'));
    } else {
      const ok = await build(pub.slug);
      process.exitCode = 0;
      if (!ok) throw new Error('le contrôle du site construit a échoué');
    }
    await deployDist(pub.slug);
    if (mode !== 'offline') {
      // the copy the client can download: secondary, a failure is only a warning
      try {
        const zip = await zipDist(pub.slug);
        const body = await readFile(zip);
        await rm(zip, { force: true });
        if (body.byteLength > ZIP_MAX) console.log(yellow(`  copie téléchargeable non envoyée : ${Math.round(body.byteLength / 1048576)} Mo (25 maximum)`));
        else {
          const r = await fetch(`${url}/api/agent/site/${pub.project_id}/export?version=${version}`, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/zip' }, body });
          if (!r.ok) console.log(yellow(`  copie téléchargeable refusée par le studio (${r.status})`));
          else console.log(green(`  copie téléchargeable envoyée (version ${version})`));
        }
      } catch (e) { console.log(yellow(`  copie téléchargeable non faite : ${e.message}`)); }
    }
    await report({ status: 'en_ligne' });
    console.log(green(`✓ ${pub.slug} : ${mode === 'offline' ? 'hors ligne' : 'en ligne'}`));
    return true;
  } catch (e) {
    const lines = [...tail.slice(-39), `✗ ${e.message}`];
    await report({ status: 'echec', error: lines.join('\n') }).catch(() => {});
    err(red(`✗ ${pub.slug || pubId} : ${e.message}`));
    process.exitCode = 1;
    return false;
  } finally {
    inCi = false;
    console.log = log;
    console.error = err;
  }
}

/** Every publication left « local » (no GitHub secrets): built and published from this PC. */
async function publishLocal() {
  const { url, token } = studio();
  let res;
  try { res = await fetch(`${url}/api/agent/publications?status=local`, { headers: { Authorization: `Bearer ${token}` } }); } catch { die(`Studio injoignable (${url}).`); }
  const list = await res.json().catch(() => ({}));
  if (!res.ok) die(list.error || `refusé (${res.status})`);
  const pubs = list.publications || [];
  if (!pubs.length) { console.log(green('✓ Aucune publication en attente.')); return; }
  let failed = 0;
  for (const p of pubs) if (!(await ci(p.id))) failed++;
  console.log(failed ? red(`\n${failed} publication(s) en échec sur ${pubs.length}.`) : green(`\n✓ ${pubs.length} publication(s) faite(s).`));
  if (failed) process.exitCode = 1;
}

// ---------------------------------------------------------------- commands
const slug = args[0];
const baseFlag = flagValue('--base') ? normBase(flagValue('--base')) : undefined;
switch (cmd) {
  case 'init': await init(args[0]); break;
  case 'photos': await photos(slug); break;
  case 'check': {
    const strict = flags.has('--strict');
    const r = await check(slug, { strict });
    if (r.errors.length || (strict && r.blockers.length)) process.exitCode = 1;
    break;
  }
  case 'dev': await photos(slug); await check(slug); await astro(slug, 'dev', baseFlag); break;
  case 'preview': await astro(slug, 'preview', baseFlag); break;
  case 'build': await build(slug, { draft: flags.has('--draft'), base: baseFlag || '/' }); break;
  case 'demos': {
    // the demos of the studio home (Réalisations): built under /realisations/<slug>/, copied to public/
    const only = args.length ? DEMOS.filter((d) => args.includes(d)) : DEMOS;
    for (const d of only) {
      console.log(bold(`\n━━ ${d}`));
      const base = `/realisations/${d}/`;
      if (!(await build(d, { base }))) die(`${d} : la démo ne passe pas les contrôles, elle n'est pas publiée.`);
      const to = join(ROOT, 'public', 'realisations', d);
      await rm(to, { recursive: true, force: true });
      await mkdir(dirname(to), { recursive: true });
      await cp(join(dir(d), 'dist'), to, { recursive: true });
      console.log(green(`✓ Publiée dans public/realisations/${d}/ (adresse ${base})`));
    }
    break;
  }
  case 'deploy': {
    const d = join(dir(slug), 'dist');
    if (!existsSync(d)) die('Construisez d\'abord le site (build).');
    const name = flagValue('--name') || `ocs-${slug}`.slice(0, 58);
    await run(join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), ['pages', 'deploy', d, '--project-name', name, '--branch', 'main', '--commit-dirty=true']);
    break;
  }
  case 'push': await push(slug); break;
  case 'pull': await pull(slug); break;
  case 'ci': await ci(args[0]); break;
  case 'publish': await publishLocal(); break;
  case 'submit': {
    const [task, link, ...summary] = args;
    if (!task || !/^https:\/\//.test(link || '')) die('Usage : submit <task-id> <https://…> [résumé]');
    const { url, token } = studio();
    const r = await fetch(`${url}/api/agent/jobs/${task}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'result', url: link, summary: summary.join(' ') || 'Site construit avec le kit, contrôles passés.', agent: 'Développeur' }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) die(out.error || `refusé (${r.status})`);
    console.log(green('✓ Rendu : la fiche est dans la boîte de validation du studio.'));
    break;
  }
  default:
    console.log('Commandes : init <projet> · photos <slug> · check <slug> [--strict] · dev <slug> · build <slug> [--draft] · demos · deploy <slug> · submit <tâche> <url> · push <slug> · pull <slug> [--project id] · ci <publication> [--mode offline] · publish');
}
