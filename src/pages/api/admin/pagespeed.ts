// Measures a client site with Google PageSpeed Insights (free) before the founder validates it.
// Optional secret PAGESPEED_KEY raises the daily quota.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { safeUrl } from '../../../lib/urls';

export const prerender = false;

export const GET: APIRoute = async ({ locals, url }) => {
  const env = getEnv(locals) as any;
  if ((locals as any).session?.role !== 'admin') return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  const target = safeUrl(url.searchParams.get('url'));
  if (!target) return Response.json({ error: 'Lien invalide.' }, { status: 400 });
  const host = new URL(target).hostname;
  if (/^(localhost|127\.|10\.|192\.168\.|\[::1\])|\.(local|test|example)$/.test(host)) {
    return Response.json({ error: 'La mesure ne fonctionne que sur un site publié sur Internet (pas en local ni sur une adresse d\'exemple).' }, { status: 400 });
  }
  const api = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  api.searchParams.set('url', target);
  api.searchParams.set('strategy', url.searchParams.get('strategy') === 'desktop' ? 'desktop' : 'mobile');
  for (const c of ['performance', 'accessibility', 'best-practices', 'seo']) api.searchParams.append('category', c);
  if (env.PAGESPEED_KEY) api.searchParams.set('key', env.PAGESPEED_KEY);
  try {
    const r = await fetch(api.toString());
    const data: any = await r.json();
    if (!r.ok) return Response.json({ error: data?.error?.message || 'Mesure impossible pour le moment.' }, { status: 502 });
    const lh = data.lighthouseResult;
    const cat = (k: string) => Math.round((lh?.categories?.[k]?.score ?? 0) * 100);
    const audit = (k: string) => lh?.audits?.[k];
    return Response.json({
      scores: { performance: cat('performance'), accessibilite: cat('accessibility'), bonnes_pratiques: cat('best-practices'), seo: cat('seo') },
      lcp: audit('largest-contentful-paint')?.displayValue, cls: audit('cumulative-layout-shift')?.displayValue,
      tbt: audit('total-blocking-time')?.displayValue, fcp: audit('first-contentful-paint')?.displayValue,
      poids: audit('total-byte-weight')?.displayValue,
    });
  } catch {
    return Response.json({ error: 'Le service de mesure ne répond pas. Réessaie dans un instant.' }, { status: 502 });
  }
};
