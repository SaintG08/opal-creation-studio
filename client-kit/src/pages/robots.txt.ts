// Search engines only index the site once it is live on the client's domain.
import { site } from '../lib/site';

export function GET() {
  const base = (site.site_url || '').replace(/\/$/, '');
  const body = site.status === 'live'
    ? `User-agent: *\nAllow: /\n${base ? `Sitemap: ${base}/sitemap.xml\n` : ''}`
    : 'User-agent: *\nDisallow: /\n';
  return new Response(body, { headers: { 'Content-Type': 'text/plain' } });
}
