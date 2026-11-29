// Small settings of the dashboard (monthly goal).
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { setSetting } from '../../../lib/db';
import { backTo, withMsg } from '../../../lib/back';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return redirect('/login', 303);
  const f = await request.formData();
  const back = backTo(request, '/admin');
  const euros = Math.round(Number(String(f.get('goal') || '').replace(/[^\d.,]/g, '').replace(',', '.')));
  if (!euros || euros < 1 || euros > 10_000_000) return redirect(withMsg(back, 'erreur', 'Objectif invalide.'), 303);
  await setSetting(env, 'goal', String(euros * 100));
  return redirect(withMsg(back, 'ok', 'Objectif du mois enregistré.'), 303);
};
