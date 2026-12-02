// Hand in an agent's work manually (useful before the agents are connected, or to take over a task).
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { backTo, withMsg } from '../../../lib/back';
import { getTask, agentSubmit } from '../../../lib/workflow';
import { safeUrl } from '../../../lib/urls';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return redirect('/login', 303);
  const back = backTo(request, '/admin/production');
  const f = await request.formData();
  const url = safeUrl(f.get('url'));
  if (!url) return redirect(withMsg(back, 'erreur', 'Lien invalide : il doit commencer par https://.'), 303);
  try {
    await agentSubmit(env, await getTask(env, String(f.get('id') || '')), url, String(f.get('summary') || '').slice(0, 500), 'toi');
    return redirect(withMsg(back, 'ok', 'Résultat envoyé dans « À valider ».'), 303);
  } catch (e: any) {
    return redirect(withMsg(back, 'erreur', e?.message || 'Erreur.'), 303);
  }
};
