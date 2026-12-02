// Messages received: mark as read / handled, or reply by e-mail.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one, run } from '../../../lib/db';
import { backTo, withMsg } from '../../../lib/back';
import { mail, sendEmail } from '../../../lib/email';
import { logEvent } from '../../../lib/workflow';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return redirect('/login', 303);
  const back = backTo(request, '/admin/messages');
  const go = (k: 'ok' | 'erreur', m: string) => redirect(withMsg(back, k, m), 303);
  const f = await request.formData();
  const msg = await one<any>(env, 'SELECT * FROM messages WHERE id = ?', String(f.get('id') || ''));
  if (!msg) return go('erreur', 'Message introuvable.');
  const action = String(f.get('action') || '');
  if (action === 'repondre') {
    const text = String(f.get('text') || '').trim().slice(0, 4000);
    if (!text) return go('erreur', 'Écrivez votre réponse.');
    if (!msg.email) return go('erreur', 'Ce message n\'a pas d\'adresse e-mail.');
    const m = mail.reply(env, text);
    await sendEmail(env, msg.email, `Re : ${msg.subject}`.slice(0, 200), m.html);
    await run(env, "UPDATE messages SET status = 'traite' WHERE id = ?", msg.id);
    if (msg.project_id) await logEvent(env, msg.project_id, 'toi', `Réponse envoyée : ${text.slice(0, 80)}`);
    return go('ok', 'Réponse envoyée.');
  }
  const status = action === 'traite' ? 'traite' : action === 'lu' ? 'lu' : 'nouveau';
  await run(env, 'UPDATE messages SET status = ? WHERE id = ?', status, msg.id);
  return go('ok', status === 'traite' ? 'Marqué comme traité.' : status === 'lu' ? 'Marqué comme lu.' : 'Marqué comme nouveau.');
};
