// The founder's buttons on the clients' content changes (/admin/modifications) and on a client's card:
// Valider et publier, Corriger puis publier, Refuser (reason emailed), Annuler a change already online,
// Mettre hors ligne / Remettre en ligne. GET serves a client's stored photo for the before / after thumbnails.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one } from '../../../lib/db';
import { backTo, withMsg } from '../../../lib/back';
import { approveChange, refuseChange, revertChange } from '../../../lib/contentFlow';
import { createPublication } from '../../../lib/publish';
import { applyEdits } from '../../../lib/changeView';
import { photoKey, isPhotoName } from '../../../lib/siteContent';

export const prerender = false;

const NB = ' ';
const parse = (s: unknown) => {
  try { const v = JSON.parse(String(s || '[]')); return Array.isArray(v) ? v : []; } catch { return []; }
};
const where = (status: string) => (status === 'local' ? 'à lancer depuis le PC (npm run site -- publish)' : 'en ligne dans quelques minutes');

export const GET: APIRoute = async ({ locals, url }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return new Response('Non autorisé', { status: 401 });
  const project = String(url.searchParams.get('project') || '');
  const name = String(url.searchParams.get('name') || '');
  if (!/^pr_[a-z0-9]+$/.test(project) || !isPhotoName(name) || name === 'logo.svg') return new Response('Introuvable', { status: 404 });
  const obj = await env.FILES.get(photoKey(project, name));
  if (!obj) return new Response('Introuvable', { status: 404 });
  return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
};

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return redirect('/login', 303);
  const f = await request.formData();
  const back = backTo(request, '/admin/modifications');
  const go = (k: 'ok' | 'erreur', m: string) => redirect(withMsg(back, k, m), 303);
  const action = String(f.get('action') || '');
  try {
    if (action === 'hors_ligne' || action === 'en_ligne') {
      const p = await one<any>(env, 'SELECT id FROM projects WHERE id = ?', String(f.get('project') || ''));
      if (!p) return go('erreur', 'Projet introuvable.');
      const c = await one<any>(env, 'SELECT version FROM site_content WHERE project_id = ?', p.id);
      if (!c) return go('erreur', 'Ce site n\'a pas encore de contenu au studio.');
      const pub = await createPublication(env, p.id, action === 'hors_ligne' ? 'offline' : 'publish');
      return go('ok', action === 'hors_ligne'
        ? `Mise hors ligne demandée${NB}: ${where(pub.status)}.`
        : `Remise en ligne demandée${NB}: ${where(pub.status)}.`);
    }

    const id = String(f.get('id') || '');
    const ch = await one<any>(env, 'SELECT * FROM content_changes WHERE id = ?', id);
    if (!ch) return go('erreur', 'Modification introuvable.');
    const pubStatus = async (pid: string) => (await one<any>(env, 'SELECT status FROM publications WHERE id = ?', pid))?.status || '';
    switch (action) {
      case 'valider': {
        const { publicationId } = await approveChange(env, id, 'studio');
        return go('ok', `Validé${NB}: ${where(await pubStatus(publicationId))}.`);
      }
      case 'corriger': {
        const edits: Record<number, string> = {};
        for (const [k, v] of f.entries()) {
          const m = /^after\.(\d{1,3})$/.exec(k);
          if (m && typeof v === 'string') edits[Number(m[1])] = v;
        }
        const { publicationId } = await approveChange(env, id, 'studio', applyEdits(parse(ch.changes), edits));
        return go('ok', `Corrigé et validé${NB}: ${where(await pubStatus(publicationId))}.`);
      }
      case 'refuser':
        await refuseChange(env, id, String(f.get('reason') || ''));
        return go('ok', `Refusé${NB}: le client reçoit le motif par e-mail.`);
      case 'annuler':
        await revertChange(env, id);
        return go('ok', `Annulé${NB}: la version précédente est republiée.`);
    }
    return go('erreur', 'Action inconnue.');
  } catch (e: any) {
    return go('erreur', e?.message || 'Erreur.');
  }
};
