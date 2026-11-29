// Client-site kit: one static Astro site per client, built from clients/<slug>/site.json.
// The design (theme) lives here; the client's words, photos and settings live in clients/<slug>/.
// Never run directly: use  npm run site -- dev|build <slug>  (scripts/client-site.mjs sets OCS_CLIENT).
import { defineConfig } from 'astro/config';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const slug = process.env.OCS_CLIENT;
if (!slug || !/^[a-z0-9-]+$/.test(slug)) throw new Error('OCS_CLIENT manquant : lance « npm run site -- build <slug> ».');
const clientDir = fileURLToPath(new URL(`../clients/${slug}/`, import.meta.url));
const sitePath = `${clientDir}site.json`;
if (!existsSync(sitePath)) throw new Error(`Introuvable : clients/${slug}/site.json`);
const site = JSON.parse(readFileSync(sitePath, 'utf8'));
const THEMES = ['lumen', 'nacre', 'chene'];
if (!THEMES.includes(site.theme)) throw new Error(`Thème inconnu « ${site.theme} » (attendu : ${THEMES.join(', ')}).`);
// fonts: the theme's pair, or another pair chosen for an Opale / Diamant design (design.font)
const THEME_FONT = { lumen: 'fraunces', nacre: 'cormorant', chene: 'archivo' };
const custom = site.plan !== 'quartz' && Object.values(THEME_FONT).includes(site.design?.font);
const font = custom ? site.design.font : THEME_FONT[site.theme];
// 3D layer: only Diamant sites carry it in their build
const scene = site.plan === 'diamant' && site.design?.scene !== 'none' ? 'Scene3D' : 'Empty';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  site: site.site_url || undefined,
  publicDir: `${clientDir}public`,
  outDir: `${clientDir}dist`,
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'always' },
  server: { port: 4330, host: '127.0.0.1' },
  devToolbar: { enabled: false },
  vite: {
    resolve: {
      alias: {
        '@client': clientDir,
        '@theme': fileURLToPath(new URL(`./src/themes/${site.theme}/`, import.meta.url)),
        '@font': fileURLToPath(new URL(`./src/fonts/${font}/`, import.meta.url)),
        '@scene': fileURLToPath(new URL(`./src/components/${scene}.astro`, import.meta.url)),
      },
    },
  },
});
