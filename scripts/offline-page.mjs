// The page a client site shows when its Tranquillité subscription has ended (publication mode « offline »):
// the business name in its accent colour, « Site momentanément indisponible », the phone and e-mail when known.
// One static HTML file, no script, no photo: written as dist/index.html and dist/404.html, so every address of
// the old site lands on it.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ACCENT } from './content/index.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const isHex = (v) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v || '');

const WORDS = {
  fr: ['Site momentanément indisponible', 'Pour nous joindre :'],
  nl: ['Website tijdelijk niet beschikbaar', 'Contacteer ons:'],
  en: ['Website temporarily unavailable', 'To reach us:'],
  es: ['Sitio web temporalmente no disponible', 'Para contactarnos:'],
  pt: ['Site temporariamente indisponível', 'Para nos contactar:'],
  it: ['Sito momentaneamente non disponibile', 'Per contattarci:'],
};

export function offlineHtml(site) {
  const langs = (Array.isArray(site?.languages) ? site.languages : []).filter((l) => WORDS[l]);
  const lang = langs[0] || 'fr';
  const name = site?.brand?.name || '';
  const accent = isHex(site?.colors?.accent) ? site.colors.accent : ACCENT[site?.theme] || '#2b2f45';
  const phone = site?.brand?.phone || '';
  const email = site?.brand?.email || '';
  const lines = (langs.length ? langs : ['fr']).map((l) => `<p class="msg" lang="${l}">${esc(WORDS[l][0])}</p>`).join('\n      ');
  const contact = phone || email
    ? `<p class="contact">${esc(WORDS[lang][1])}${phone ? ` <a href="tel:${esc(phone.replace(/[^+0-9]/g, ''))}">${esc(phone)}</a>` : ''}${phone && email ? ' ·' : ''}${email ? ` <a href="mailto:${esc(email)}">${esc(email)}</a>` : ''}</p>`
    : '';
  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>${esc(name)}</title>
    <style>
      :root { color-scheme: light; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f7f6f3; color: #24231f;
        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; padding: 24px; box-sizing: border-box; text-align: center; }
      main { max-width: 34rem; }
      h1 { margin: 0 0 18px; font-size: clamp(1.8rem, 6vw, 2.6rem); line-height: 1.15; color: ${accent}; }
      .bar { width: 48px; height: 3px; margin: 0 auto 22px; background: ${accent}; border-radius: 2px; }
      .msg { margin: 0 0 6px; font-size: 1.1rem; }
      .msg + .msg { color: #5d5a52; font-size: 0.98rem; }
      .contact { margin: 22px 0 0; color: #5d5a52; }
      a { color: #24231f; text-underline-offset: 3px; }
    </style>
  </head>
  <body>
    <main>
      <h1>${esc(name)}</h1>
      <div class="bar"></div>
      ${lines}
      ${contact}
    </main>
  </body>
</html>
`;
}

/** Empties `distDir` and writes the offline page as index.html and 404.html. */
export async function writeOffline(distDir, site) {
  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });
  const html = offlineHtml(site);
  await writeFile(join(distDir, 'index.html'), html, 'utf8');
  await writeFile(join(distDir, '404.html'), html, 'utf8');
}
