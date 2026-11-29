// sitemap.xml for Google, with every language version of each page.
import { site, allPages, href } from '../lib/site';

export function GET() {
  const base = (site.site_url || '').replace(/\/$/, '');
  const pages = allPages().filter((p) => p.page !== 'merci');
  const byPage = new Map<string, typeof pages>();
  for (const p of pages) byPage.set(p.page, [...(byPage.get(p.page) || []), p]);
  const urls = pages.map((p) => {
    const alts = (byPage.get(p.page) || []).map((a) => `<xhtml:link rel="alternate" hreflang="${a.lang}" href="${base}${href(a.page, a.lang)}"/>`).join('');
    return `<url><loc>${base}${href(p.page, p.lang)}</loc>${alts}</url>`;
  }).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>`,
    { headers: { 'Content-Type': 'application/xml' } });
}
