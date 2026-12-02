// Client content upload (logo, photos, PDF, short clips) into Cloudflare R2. Answers with a redirect to
// Mon site, on the "Vos contenus" card, with ?ok= or ?erreur= for the flash message.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one } from '../../../lib/db';
import { logEvent } from '../../../lib/workflow';
import { saveUpload } from '../../../lib/files';

export const prerender = false;

const NB = ' ';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const session = (locals as any).session;
  if (session?.role !== 'client') return redirect('/login', 303);
  const f = await request.formData();
  const p = await one<any>(env, 'SELECT * FROM projects WHERE id = ? AND client_id = ?', String(f.get('project') || ''), session.client_id);
  const back = (kind: 'ok' | 'erreur', msg: string) => redirect(`/dashboard/projet?${kind}=${encodeURIComponent(msg)}#contenus`, 303);
  if (!p) return back('erreur', 'Projet introuvable.');

  let saved = 0;
  const refused: string[] = [];
  for (const item of f.getAll('files')) {
    if (typeof item === 'string' || !item.size) continue;
    const r = await saveUpload(env, p.id, item as File);
    if (r.id) saved++; else if (r.refused) refused.push(r.refused);
  }
  if (!saved && !refused.length) return back('erreur', 'Choisissez au moins un fichier.');
  if (saved) await logEvent(env, p.id, 'client', `${saved} fichier${saved > 1 ? 's' : ''} déposé${saved > 1 ? 's' : ''}`);
  const sent = `${saved} fichier${saved > 1 ? 's' : ''} reçu${saved > 1 ? 's' : ''}`;
  if (refused.length) return back(saved ? 'ok' : 'erreur', `${saved ? `${sent}. ` : ''}Refusé${refused.length > 1 ? 's' : ''}${NB}: ${refused.join(', ')}`);
  return back('ok', `${sent}, merci${NB}!`);
};
