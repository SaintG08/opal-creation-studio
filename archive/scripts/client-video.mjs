// Client-video factory (Remotion kit in video-kit/). Commands (npm run video -- <command> …):
//
//   init <task-id>                    clients/<slug>/videos/<task-id>/video.json from the order (agent API) and the site
//   still <slug> <id> [second]        one picture of the video, to check the look in a second
//   render <slug> <id>                music (composed for this video) + photos + render → <slug>-<id>-<format>.mp4
//   submit <slug> <id>                upload the video and its caption, then hand the result to the studio
//
// The video uses the client's colours, fonts, name and photos (clients/<slug>/site.json and photos/).
// Every video gets its own music, synthesised by video-kit/tools/compose.mjs (no licence, never twice the same).
import { readFile, writeFile, mkdir, readdir, stat, copyFile, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, extname, basename } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const KIT = join(ROOT, 'video-kit');
const CLIENTS = join(ROOT, 'clients');
const [, , cmd, ...args] = process.argv;

const red = (s) => `\x1b[31m${s}\x1b[0m`, green = (s) => `\x1b[32m${s}\x1b[0m`, yellow = (s) => `\x1b[33m${s}\x1b[0m`;
const die = (m) => { console.error(red(`✗ ${m}`)); process.exit(1); };
const slugOk = (s) => s && /^[a-z0-9-]+$/.test(s);
const slugify = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'client';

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
const run = (bin, argv, cwd = ROOT) => new Promise((res, rej) => {
  const child = spawn(bin, argv, { cwd, stdio: 'inherit', shell: false });
  child.on('exit', (c) => (c === 0 ? res() : rej(new Error(`${basename(bin)} : code ${c}`))));
});
// the timeline of the kit (plain TypeScript, read directly by node): real length, scene list
const TL = await import(pathToFileURL(join(KIT, 'src', 'timeline.ts')).href);
const VENV_PY = process.env.CHATTERBOX_PY || join(process.env.LOCALAPPDATA || '', 'Knowledgism', 'tools', 'chatterbox', 'venv', 'Scripts', 'python.exe');
const AI_NOTE = { fr: 'Voix générée par IA', nl: 'Stem gegenereerd door AI', en: 'AI-generated voice', es: 'Voz generada por IA', pt: 'Voz gerada por IA', it: 'Voce generata dall\'IA' };
const SCENE_HINT = { intro: 'ouverture (nom)', title: 'photo + titre', photo: 'photo + titre', product: 'produit en 3D + titre', detail: 'détail', price: 'le prix', before: 'avant / après', announce: 'l\'annonce', montage: 'les coulisses', carousel: 'carrousel 3D', values: 'les points forts', quote: 'l\'avis client', cta: 'appel à l\'action' };
const run2 = (bin, argv, cwd = ROOT) => new Promise((res, rej) => {
  const child = spawn(bin, argv, { cwd, stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.on('exit', (c) => (c === 0 ? res(out) : rej(new Error(`${basename(bin)} : code ${c}`))));
});
const remotion = (argv) => run(process.execPath, [join(KIT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), ...argv], KIT);

// ---------------------------------------------------------------- what the order means
const TEMPLATE = { 'Nouveauté': 'nouveaute', 'Promotion': 'promotion', 'Avant / après': 'avant-apres', 'Annonce (horaires, fermeture)': 'annonce', 'Coulisses': 'coulisses', 'Présentation': 'presentation' };
const LANG = { Français: 'fr', Nederlands: 'nl', English: 'en', Español: 'es', Português: 'pt', Italiano: 'it' };
const WORDS = {
  cta: { fr: 'Contactez-nous', nl: 'Neem contact op', en: 'Get in touch', es: 'Contáctenos', pt: 'Contacte-nos', it: 'Contattateci' },
  before: { fr: 'Avant', nl: 'Voor', en: 'Before', es: 'Antes', pt: 'Antes', it: 'Prima' },
  after: { fr: 'Après', nl: 'Na', en: 'After', es: 'Después', pt: 'Depois', it: 'Dopo' },
  new: { fr: 'Nouveau', nl: 'Nieuw', en: 'New', es: 'Nuevo', pt: 'Novo', it: 'Novità' },
};
const THEME_LOOK = {
  lumen: { accent: '#b35730', accent2: '#e7c9a5', bg: '#fbf7f0', ink: '#2e2019', dark: '#2e2019', darkInk: '#f6efe4', font: 'fraunces' },
  nacre: { accent: '#24382f', accent2: '#c9a96e', bg: '#fdfaf7', ink: '#1f2a25', dark: '#24382f', darkInk: '#f6ece7', font: 'cormorant' },
  chene: { accent: '#a2602a', accent2: '#d79a5b', bg: '#f3f0e8', ink: '#1c1d1b', dark: '#1c1d1b', darkInk: '#f3f0e8', font: 'archivo' },
};
// music of each mood (the composer writes a new tune for every video from the seed)
const MOODS = {
  douce: { palette: 'glass', bpm: 88, key: 'F major', emotion: 'wonder', energy: 0.45, chords: ['Fmaj7', 'Dm7', 'Bbmaj7', 'C'], last: 'Fmaj7' },
  energique: { palette: 'glass', bpm: 116, key: 'G major', emotion: 'relief', energy: 0.8, chords: ['G', 'D', 'Em', 'C'], last: 'G' },
  elegante: { palette: 'glass', bpm: 76, key: 'A minor', emotion: 'wonder', energy: 0.38, chords: ['Am', 'Fmaj7', 'C', 'Gsus4'], last: 'Am' },
};
const moodOf = (s = '') => (/nerg/i.test(s) ? 'energique' : /l[eé]gan/i.test(s) ? 'elegante' : 'douce');
const t = (v, lang) => (v == null ? '' : typeof v === 'string' ? v : v[lang] ?? Object.values(v)[0] ?? '');
const lum = (hex) => {
  const c = hex.replace('#', ''); const n = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const readable = (bg) => ((1.05) / (lum(bg) + 0.05) >= 4.5 ? '#ffffff' : '#1d1b18');

// ---------------------------------------------------------------- init
async function init(taskId) {
  if (!taskId) die('Indique l\'identifiant de la tâche vidéo (t_…), visible dans le dossier de l\'espace studio.');
  const { url, token } = studio();
  let res;
  try { res = await fetch(`${url}/api/agent/jobs?kind=video`, { headers: { Authorization: `Bearer ${token}` } }); } catch { die(`Le studio ne répond pas sur ${url}.`); }
  if (!res.ok) die(`Le studio refuse l'accès (${res.status}).`);
  const job = (await res.json()).jobs.find((j) => j.id === taskId);
  if (!job?.project) die(`Aucune vidéo en attente chez les agents pour « ${taskId} ».`);
  const p = job.project, o = job.instructions || {};
  const slug = slugify(p.client?.company || p.client?.name || 'client');
  const dir = join(CLIENTS, slug, 'videos', taskId);
  if (existsSync(join(dir, 'video.json')) && !args.includes('--force')) die(`clients/${slug}/videos/${taskId}/video.json existe déjà (--force pour l'écraser).`);
  const sitePath = join(CLIENTS, slug, 'site.json');
  const site = existsSync(sitePath) ? JSON.parse(await readFile(sitePath, 'utf8')) : null;
  const lang = LANG[o['Sous-titres']] || site?.languages?.[0] || 'fr';
  const theme = site?.theme || p.theme || 'lumen';
  const base = THEME_LOOK[theme] || THEME_LOOK.lumen;
  const pal = site?.plan !== 'quartz' ? site?.design?.palette || {} : {};
  const accent = site?.colors?.accent || base.accent;
  const look = {
    accent, accentInk: readable(accent), accent2: pal.accent2 || base.accent2, bg: pal.bg || base.bg, ink: pal.ink || base.ink,
    dark: pal.dark || base.dark, darkInk: base.darkInk, font: (site?.plan !== 'quartz' && site?.design?.font) || base.font,
  };
  const template = TEMPLATE[o.Modèle] || 'nouveaute';
  const format = /1:1/.test(o.Format || '') ? '1:1' : /16:9/.test(o.Format || '') ? '16:9' : '9:16';
  const seconds = template === 'presentation' ? 45 : Number(String(o.Durée || '15').match(/\d+/)?.[0] || 15);
  // 1. photos and clips the client sent with this order (or in « Vos contenus »)
  const media = [];
  const ordered = String(o.Médias || '').split(',').filter(Boolean);
  try {
    const list = await (await fetch(`${url}/api/agent/files/${taskId}`, { headers: { Authorization: `Bearer ${token}` } })).json();
    const wanted = (list.files || []).filter((f) => (ordered.length ? ordered.includes(f.id) : /^(image|video)\//.test(f.type)) && !/^image\/svg/.test(f.type));
    await mkdir(join(dir, 'media'), { recursive: true });
    for (const f of wanted.slice(0, 12)) {
      const r = await fetch(f.url, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) continue;
      const name = `${f.id}${extname(f.name).toLowerCase() || (f.type.startsWith('video') ? '.mp4' : '.jpg')}`;
      await writeFile(join(dir, 'media', name), Buffer.from(await r.arrayBuffer()));
      media.push(`media/${name}`);
    }
  } catch { /* no client files: the site's photos are used */ }
  // 2. the photos of the client's website
  const photosDir = join(CLIENTS, slug, 'photos');
  const sitePhotos = existsSync(photosDir) ? (await readdir(photosDir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => `photos/${f}`) : [];
  const photos = [...media, ...sitePhotos].slice(0, 6);
  const brand = site?.brand || {};
  const video = {
    $comment: 'Vidéo commandée par le client. Complète les TODO (textes courts : ce sont les sous-titres à l\'écran), choisis les photos (dans clients/<client>/photos ou dans photos/ à côté de ce fichier), puis : npm run video -- still <client> <id>, et render.',
    task_id: taskId, project_id: p.id, client: slug, lang, mood: moodOf(o.Ambiance), date: o.Date || '',
    order: o,
    caption: { text: 'TODO: légende prête à publier (2 phrases, appel à l\'action)', hashtags: ['TODO'] },
    voice: { on: false, lines: [] },
    props: {
      level: p.plan || 'quartz', template, format, seconds,
      brand: { name: brand.name || p.client?.company || p.client?.name || '', tagline: t(brand.tagline, lang), contact: brand.phone || brand.address || '' },
      look,
      text: {
        kicker: template === 'nouveaute' ? WORDS.new[lang] : '',
        headline: o.Texte || 'TODO',
        sub: template === 'nouveaute' ? 'TODO: une phrase de détail' : '',
        lines: ['coulisses', 'annonce', 'presentation'].includes(template) ? ['TODO', 'TODO', 'TODO'] : [],
        price: template === 'promotion' ? 'TODO' : '', oldPrice: '', until: template === 'promotion' || template === 'annonce' ? o.Date || '' : '',
        quote: template === 'presentation' ? t(site?.reviews?.items?.[0]?.text, lang) : '', quoteBy: template === 'presentation' ? site?.reviews?.items?.[0]?.author || '' : '',
        before: WORDS.before[lang], after: WORDS.after[lang],
        cta: t(site?.hero?.cta?.label, lang) || WORDS.cta[lang],
      },
      photos,
      ...(template === 'avant-apres' ? { beforePhoto: 'TODO: photos/avant.jpg', afterPhoto: 'TODO: photos/apres.jpg' } : {}),
    },
  };
  // voice-over (Opale, Diamant): one short sentence per scene, numbers written in words
  const withVoice = (p.plan === 'opale' || p.plan === 'diamant') && !/sans voix/i.test(o.Voix || '');
  if (withVoice) {
    const kinds = TL.steps(video.props).map(([k]) => k);
    video.voice = { on: true, scenes: kinds.map((k) => SCENE_HINT[k] || k), lines: kinds.map((k) => (k === 'intro' ? '' : `TODO: phrase dite pendant « ${SCENE_HINT[k] || k} » (nombres en toutes lettres)`)) };
  }
  await mkdir(join(dir, 'photos'), { recursive: true });
  await writeFile(join(dir, 'video.json'), JSON.stringify(video, null, 2) + '\n', 'utf8');
  console.log(green(`✓ clients/${slug}/videos/${taskId}/video.json`) + ` (${template}, ${format}, ${seconds} s, ${video.mood}, ${lang})`);
  console.log(`  Médias : ${media.length} envoyé(s) par le client, ${sitePhotos.length} photo(s) du site${withVoice ? ' · voix off à écrire (voice.lines)' : ''}`);
  console.log(`  Ensuite : npm run video -- still ${slug} ${taskId}   puis   npm run video -- render ${slug} ${taskId}`);
}

// ---------------------------------------------------------------- shared: load, check, prepare files for Remotion
async function load(slug, id) {
  if (!slugOk(slug) || !id) die('Usage : <client> <id-de-la-vidéo>');
  const dir = join(CLIENTS, slug, 'videos', id);
  const file = join(dir, 'video.json');
  if (!existsSync(file)) die(`Introuvable : clients/${slug}/videos/${id}/video.json`);
  const v = JSON.parse(await readFile(file, 'utf8'));
  return { v, dir };
}

function check(v, { strict = true } = {}) {
  const errors = [];
  const walk = (x, path) => {
    if (typeof x === 'string' && /TODO/.test(x)) errors.push(`À écrire : ${path}`);
    else if (Array.isArray(x)) x.forEach((y, i) => walk(y, `${path}.${i}`));
    else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) if (k !== '$comment' && k !== 'order') walk(y, path ? `${path}.${k}` : k);
  };
  walk(v, '');
  const p = v.props;
  if (!['quartz', 'opale', 'diamant'].includes(p.level)) errors.push(`Formule inconnue : ${p.level}`);
  if (p.format === '16:9' && p.level !== 'diamant') errors.push('Le format horizontal est réservé à Diamant.');
  if (p.format === '1:1' && p.level === 'quartz') errors.push('Le format carré est inclus à partir d\'Opale.');
  if (p.template === 'presentation' && p.level !== 'diamant') errors.push('La vidéo de présentation est réservée à Diamant.');
  if (p.text.headline.length > 70) errors.push(`Texte principal trop long (${p.text.headline.length} caractères, 70 maximum : il doit se lire en 2 secondes).`);
  for (const [i, l] of (p.text.lines || []).entries()) if (l.length > 42) errors.push(`Ligne ${i + 1} trop longue (${l.length} caractères, 42 maximum).`);
  if (v.voice?.on) {
    if (p.level === 'quartz') errors.push('La voix off est incluse à partir d\'Opale.');
    for (const [i, l] of (v.voice.lines || []).entries()) {
      if (/\d/.test(l || '')) errors.push(`Voix, phrase ${i + 1} : écris les nombres en toutes lettres (« dix-neuf euros »), la voix les lit mieux.`);
      if ((l || '').length > 140) errors.push(`Voix, phrase ${i + 1} trop longue (${l.length} caractères, 140 maximum).`);
    }
  }
  if (p.template === 'avant-apres' && (!p.beforePhoto || !p.afterPhoto)) errors.push('Avant / après : beforePhoto et afterPhoto sont obligatoires.');
  if (['coulisses', 'presentation'].includes(p.template) && p.photos.length < 3) errors.push('Il faut au moins 3 photos pour ce modèle.');
  if (!p.photos.length && !['annonce'].includes(p.template)) errors.push('Aucune photo.');
  if (strict && errors.length) { for (const e of errors) console.log(red(`  ✗ ${e}`)); die('La vidéo n\'est pas prête.'); }
  return errors;
}

/** Copies the photos (resized, 1920 px max) and the props into video-kit/public/jobs/<slug>-<id>/. */
async function prepare(slug, id, v, dir) {
  const job = `jobs/${slug}-${id}`;
  const out = join(KIT, 'public', job);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const sharp = (await import('sharp')).default;
  const map = async (rel) => {
    if (!rel) return rel;
    const [file, start] = rel.split('@');
    const local = [join(dir, file), join(CLIENTS, slug, file)].find((f) => existsSync(f));
    if (!local) die(`Fichier introuvable : ${file} (cherché dans la vidéo puis dans clients/${slug}/).`);
    if (/\.(mp4|mov|m4v|webm|3gp)$/i.test(file)) {
      const name = `${basename(file, extname(file))}.mp4`;
      const from = Number(start || 0);
      await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(from), '-i', local, '-t', '20', '-an',
        '-vf', "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))',fps=30", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', join(out, name)]);
      return `${job}/${name}`;
    }
    const name = `${basename(file, extname(file))}.jpg`;
    await sharp(local).rotate().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86 }).toFile(join(out, name));
    return `${job}/${name}`;
  };
  const props = structuredClone(v.props);
  props.bpm = TL.BPM[v.mood] || TL.BPM.douce;
  props.photos = await Promise.all(props.photos.map(map));
  if (props.beforePhoto) props.beforePhoto = await map(props.beforePhoto);
  if (props.afterPhoto) props.afterPhoto = await map(props.afterPhoto);
  return { props, out, job };
}

/** A music written for this video only: the mood gives the style, the video id gives the tune. */
async function music(v, out, job) {
  const m = MOODS[v.mood] || MOODS.douce;
  let seed = 0;
  for (const c of `${v.client}-${v.task_id}`) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const sheet = {
    title: `${v.client} ${v.task_id}`, palette: m.palette, seed, bpm: m.bpm, key: m.key, barsPerChord: 1,
    seconds: (v.total || v.props.seconds) + 1.5, fadeOut: 1.5, lastChord: m.last,
    sections: [{ at: 0, emotion: m.emotion, energy: m.energy, chords: m.chords }],
  };
  const sheetPath = join(out, 'music.json'), wav = join(out, 'music.wav'), mp3 = join(out, 'music.mp3');
  await writeFile(sheetPath, JSON.stringify(sheet), 'utf8');
  await run(process.execPath, [join(KIT, 'tools', 'compose.mjs'), sheetPath, wav]);
  // social networks play loud: -16 LUFS (the composer writes about -23.5)
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-b:a', '192k', mp3]);
  await rm(wav, { force: true });
  return `${job}/music.mp3`;
}

// ---------------------------------------------------------------- commands
const [slug, id] = args;
switch (cmd) {
  case 'init': await init(args[0]); break;
  case 'still': {
    const { v, dir } = await load(slug, id);
    const errors = check(v, { strict: false });
    if (errors.length) console.log(yellow(`  ! ${errors.length} point(s) à compléter avant le rendu final (l'image se fait quand même).`));
    const { props, out } = await prepare(slug, id, v, dir);
    const propsFile = join(out, 'props.json');
    await writeFile(propsFile, JSON.stringify(props), 'utf8');
    const sec = Number(args[2] ?? Math.min(props.seconds - 1, 3));
    const png = join(dir, `apercu-${sec}s.png`);
    await remotion(['still', 'src/index.ts', 'ClientVideo', png, `--props=${propsFile}`, `--frame=${Math.round(sec * 30)}`]);
    console.log(green(`✓ ${png}`));
    break;
  }
  case 'render': {
    const { v, dir } = await load(slug, id);
    check(v);
    const t0 = Date.now();
    const { props, out, job } = await prepare(slug, id, v, dir);
    if (v.voice?.on) {
      if (!existsSync(VENV_PY)) die(`Python de Chatterbox introuvable : ${VENV_PY} (variable CHATTERBOX_PY).`);
      // the spoken lines are kept next to video.json (voix/): only new or changed sentences are spoken again
      const ex = props.level === 'diamant' ? 0.65 : 0.55;
      const cacheDir = join(dir, 'voix');
      await mkdir(cacheDir, { recursive: true });
      const cacheFile = join(cacheDir, 'voix.json');
      const cache = existsSync(cacheFile) ? JSON.parse(await readFile(cacheFile, 'utf8')) : {};
      const keyOf = (text) => `${v.lang}|${ex}|${text}`;
      const lines = v.voice.lines.map((text, i) => ({ text: (text || '').trim(), out: join(cacheDir, `voix-${i + 1}.wav`) }));
      const todo = lines.filter((l) => l.text && !(cache[l.out]?.key === keyOf(l.text) && existsSync(l.out)));
      if (todo.length) {
        const jobFile = join(out, 'voix.json');
        await writeFile(jobFile, JSON.stringify({ lang: v.lang, exaggeration: ex, lines: todo }), 'utf8');
        console.log(`  Voix off : ${todo.length} phrase(s) à dire en ${v.lang}…`);
        const durs = JSON.parse((await run2(VENV_PY, [join(KIT, 'tools', 'voice.py'), jobFile])).trim().split(/\r?\n/).pop());
        todo.forEach((l, k) => (cache[l.out] = { key: keyOf(l.text), dur: durs[k] }));
        await writeFile(cacheFile, JSON.stringify(cache, null, 2), 'utf8');
      } else console.log('  Voix off : phrases déjà dites, reprises telles quelles');
      props.voice = await Promise.all(lines.map(async (l, i) => {
        if (!l.text) return null;
        await copyFile(l.out, join(out, `voix-${i + 1}.wav`));
        return { src: `${job}/voix-${i + 1}.wav`, dur: cache[l.out].dur };
      }));
      props.aiNote = AI_NOTE[v.lang] || AI_NOTE.fr;
    }
    v.total = TL.timeline(props, 30).total / 30;
    props.music = await music(v, out, job);
    const propsFile = join(out, 'props.json');
    await writeFile(propsFile, JSON.stringify(props), 'utf8');
    const mp4 = join(dir, `${slug}-${id}-${props.format.replace(':', 'x')}.mp4`);
    await remotion(['render', 'src/index.ts', 'ClientVideo', mp4, `--props=${propsFile}`]);
    const note = v.voice?.on ? `\n${AI_NOTE[v.lang] || AI_NOTE.fr}.` : '';
    await writeFile(join(dir, 'legende.txt'), `${v.caption.text}${note}\n\n${v.caption.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}\n`, 'utf8');
    const mb = ((await stat(mp4)).size / 1048576).toFixed(1);
    console.log(green(`✓ ${mp4} (${mb} Mo, rendu en ${Math.round((Date.now() - t0) / 1000)} s) + legende.txt`));
    break;
  }
  case 'submit': {
    const { v, dir } = await load(slug, id);
    const files = (await readdir(dir)).filter((f) => f.endsWith('.mp4'));
    if (!files.length) die('Aucune vidéo rendue (render d\'abord).');
    const { url, token } = studio();
    const up = async (file, type) => {
      const body = await readFile(join(dir, file));
      const r = await fetch(`${url}/api/agent/upload/${v.task_id}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': type, 'X-File-Name': encodeURIComponent(file) }, body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) die(`${file} : ${j.error || r.status}`);
      return j.url;
    };
    const links = [];
    for (const f of files) links.push(await up(f, 'video/mp4'));
    if (existsSync(join(dir, 'legende.txt'))) await up('legende.txt', 'text/plain');
    const r = await fetch(`${url}/api/agent/jobs/${v.task_id}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'result', url: links[0], summary: `Vidéo ${v.props.template} ${v.props.format}, ${v.props.seconds} s, musique composée pour elle. Légende jointe.`, agent: 'Vidéo' }) });
    if (!r.ok) die(`Rendu refusé (${r.status}).`);
    console.log(green('✓ Vidéo et légende déposées : la fiche est dans ta boîte de validation.'));
    break;
  }
  default:
    console.log('Commandes : init <tâche> · still <client> <id> [seconde] · render <client> <id> · submit <client> <id>');
}
