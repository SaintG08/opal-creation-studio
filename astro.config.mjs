import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// Marketing pages stay static; the dashboard, admin space and API run on Cloudflare
// (pages that export `prerender = false`). In local dev, D1 (database) and R2 (files)
// are emulated by Wrangler, no Cloudflare account needed.
// React is only used for small interactive islands; everything else is plain HTML.
const building = process.argv.includes('build');
export default defineConfig({
  site: 'https://opalcreationstudio.com',
  adapter: cloudflare({
    // remoteBindings off: Workers AI (binding AI) needs a Cloudflare login in dev; locally the studio translates with
    // devTranslator (src/lib/translate.ts) instead, so dev keeps working with no account.
    platformProxy: { enabled: true, remoteBindings: false },
    imageService: 'passthrough',
    // the demo sites (public/realisations/) are plain files: serve them without waking the worker
    // (the generated route list stops at 100 entries, so it cannot list their pages one by one)
    routes: { extend: { exclude: [{ pattern: '/realisations/*' }] } },
  }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        // the mist intro, shared with the Diamant client sites (shared/mist-intro.ts)
        '@shared': fileURLToPath(new URL('./shared/', import.meta.url)),
        // React 19's default server renderer needs MessageChannel, which Cloudflare Workers lack:
        // the built site would crash at startup. The "edge" renderer works there (dev keeps the default).
        ...(building ? { 'react-dom/server': 'react-dom/server.edge' } : {}),
      },
    },
    server: { fs: { allow: [fileURLToPath(new URL('.', import.meta.url))] } },
  },
  // old addresses (emails already sent, bookmarks) keep working
  redirects: {
    '/demarrer': '/commander',
    '/espace': '/dashboard',
    '/espace/connexion': '/login',
    '/espace/verifier': '/login/verifier',
    '/espace/demandes': '/dashboard/demandes',
    '/admin/connexion': '/login',
    '/admin/verifier': '/login/verifier',
    '/modification': '/dashboard/demandes',
    // the old hand-made demos are now real sites built by the generator (public/realisations/)
    '/demos/cafe': '/realisations/exemple-lumen/',
    '/demos/coiffure': '/realisations/exemple-nacre/',
    '/demos/artisan': '/realisations/exemple-chene/',
  },
});
