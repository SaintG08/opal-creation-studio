import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Marketing pages stay static; the dashboard, admin space and API run on Cloudflare
// (pages that export `prerender = false`). In local dev, D1 (database) and R2 (files)
// are emulated by Wrangler, no Cloudflare account needed.
// React is only used for small interactive islands (the home demo); everything else is plain HTML.
export default defineConfig({
  site: 'https://opalcreationstudio.com',
  adapter: cloudflare({
    platformProxy: { enabled: true },
    imageService: 'passthrough',
  }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // React 19's default server renderer needs MessageChannel, which Cloudflare Workers lack:
    // the built site would crash at startup. The "edge" renderer works there (dev keeps the default).
    resolve: process.argv.includes('build') ?{ alias: { 'react-dom/server': 'react-dom/server.edge' } } : {},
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
  },
});
