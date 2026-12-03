// « Télécharger mon site » (spec §8.5): the newest export zip of the client's own site, from the cancellation
// and for 90 days after the end of the subscription. Each publication uploads one (scripts/client-site.mjs).
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one } from '../../../lib/db';
import { lastExport } from '../../../lib/siteContent';
import { exportOpen } from '../../../lib/requests';

export const prerender = false;

export const GET: APIRoute = async ({ locals, url, redirect }) => {
  const env = getEnv(locals);
  const session = (locals as any).session;
  if (session?.role !== 'client') return redirect('/login', 303);
  const fail = (m: string) => redirect(`/dashboard/factures?erreur=${encodeURIComponent(m)}#fin`, 303);
  const p = await one<any>(env, 'SELECT * FROM projects WHERE id = ? AND client_id = ?', String(url.searchParams.get('project') || ''), session.client_id);
  if (!p) return fail('Projet introuvable.');
  if (!exportOpen(p, Date.now())) return fail('Le téléchargement s\'ouvre à la résiliation et reste possible 90 jours après la fin de l\'abonnement.');
  const last = await lastExport(env, p.id);
  const obj = last ? await env.FILES.get(last.key) : null;
  if (!last || !obj) return fail('Aucune copie de votre site n\'est encore prête. Écrivez-nous : nous vous l\'envoyons.');
  const c = await one<any>(env, 'SELECT slug FROM site_content WHERE project_id = ?', p.id);
  const name = `${String(c?.slug || 'mon-site').replace(/[^a-z0-9-]/g, '') || 'mon-site'}-version-${last.version}.zip`;
  return new Response(obj.body, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  });
};
