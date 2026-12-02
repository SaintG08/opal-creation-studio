// Client-site kit: one static Astro site per client, built from clients/<slug>/site.json.
// The design (theme) lives here; the client's words, photos and settings live in clients/<slug>/.
// Never run directly: use  npm run site -- dev|build <slug>  (scripts/client-site.mjs sets OCS_CLIENT).
// OCS_BASE builds the site in a sub-folder (the studio demos live under /realisations/<slug>/).
import { defineConfig } from 'astro/config';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const slug = process.env.OCS_CLIENT;
if (!slug || !/^[a-z0-9-]+$/.test(slug)) throw new Error('OCS_CLIENT manquant : lancez « npm run site -- build <slug> ».');
const clientDir = fileURLToPath(new URL(`../clients/${slug}/`, import.meta.url));
const sitePath = `${clientDir}site.json`;
if (!existsSync(sitePath)) throw new Error(`Introuvable : clients/${slug}/site.json`);
const site = JSON.parse(readFileSync(sitePath, 'utf8'));
const THEMES = ['lumen', 'nacre', 'chene', 'canopee'];
if (!THEMES.includes(site.theme)) throw new Error(`Thème inconnu « ${site.theme} » (attendu : ${THEMES.join(', ')}).`);
// fonts: the theme's pair, or another pair chosen for an Opale / Diamant design (design.font)
const THEME_FONT = { lumen: 'fraunces', nacre: 'cormorant', chene: 'archivo', canopee: 'geist' };
const FONTS = ['fraunces', 'cormorant', 'archivo', 'geist'];
const custom = site.plan !== 'quartz' && FONTS.includes(site.design?.font);
const font = custom ? site.design.font : THEME_FONT[site.theme];
// 3D layer: only Diamant sites carry it in their build
const scene = site.plan === 'diamant' && site.design?.scene !== 'none' ? 'Scene3D' : 'Empty';
// "/realisations/exemple-lumen/" or the root of the client's own domain
const rawBase = (process.env.OCS_BASE || '').trim();
if (rawBase && !/^\/[a-z0-9/_-]*$/i.test(rawBase)) throw new Error(`OCS_BASE invalide « ${rawBase} » (exemple : /realisations/mon-client/).`);
const base = rawBase ? (rawBase.endsWith('/') ? rawBase : `${rawBase}/`) : '/';
const repo = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  site: site.site_url || undefined,
  base,
  publicDir: `${clientDir}public`,
  outDir: `${clientDir}dist`,
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'always' },
  server: { port: 4330, host: '127.0.0.1' },
  devToolbar: { enabled: false },
  vite: {
    resolve: {
      alias: [
        { find: '@client', replacement: clientDir },
        { find: '@theme', replacement: fileURLToPath(new URL(`./src/themes/${site.theme}/`, import.meta.url)) },
        { find: '@font', replacement: fileURLToPath(new URL(`./src/fonts/${font}/`, import.meta.url)) },
        { find: '@scene', replacement: fileURLToPath(new URL(`./src/components/${scene}.astro`, import.meta.url)) },
        // the mist intro of Diamant sites, shared with the studio home (shared/mist-intro.ts);
        // other plans get an empty component, so the module and three.js are not even in their build
        { find: '@shared', replacement: fileURLToPath(new URL('../shared/', import.meta.url)) },
        { find: '@mist', replacement: fileURLToPath(new URL(`./src/components/${site.plan === 'diamant' ? 'MistIntro' : 'Empty'}.astro`, import.meta.url)) },
        // "three" = only the classes the kit uses (src/scripts/three-kit.ts); "three/examples/…" stays as is
        { find: /^three$/, replacement: fileURLToPath(new URL('./src/scripts/three-kit.ts', import.meta.url)) },
        { find: /^three-full$/, replacement: fileURLToPath(new URL('../node_modules/three/build/three.module.js', import.meta.url)) },
      ],
    },
    // shared/ and node_modules/ sit outside the kit: the repository root covers them all
    server: { fs: { allow: [repo] } },
  },
});
