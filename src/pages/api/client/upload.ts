// Client content upload (logo, photos, PDF) into Cloudflare R2.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one } from '../../../lib/db';
import { logEvent } from '../../../lib/workflow';
import { saveUpload } from '../../../lib/files';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const session = (locals as any).session;
  if (session?.role !== 'client') return redirect('/login', 303);
  const f = await request.formData();
  const p = await one<any>(env, 'SELECT * FROM projects WHERE id = ? AND client_id = ?', String(f.get('project') || ''), session.client_id);
  const back = '/dashboard/projet';
  if (!p) return redirect(`${back}?erreur=${encodeURIComponent('Projet introuvable.')}`, 303);

  let saved = 0;
  const refused: string[] = [];
  for (const item of f.getAll('files')) {
    if (typeof item === 'string' || !item.size) continue;
    const r = await saveUpload(env, p.id, item as File);
    if (r.id) saved++; else if (r.refused) refused.push(r.refused);
  }
  if (saved) await logEvent(env, p.id, 'client', `${saved} fichier(s) déposé(s)`);
  const msg = refused.length ? `${saved} fichier(s) envoyé(s). Refusé(s) : ${refused.join(', ')}` : `${saved} fichier(s) envoyé(s), merci !`;
  return redirect(`${back}?${refused.length && !saved ? 'erreur' : 'ok'}=${encodeURIComponent(msg)}`, 303);
};
