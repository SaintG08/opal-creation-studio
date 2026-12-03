// Payments from the admin space: remind a client, and (test mode only) simulate a payment or a monthly renewal.
import type { APIRoute } from 'astro';
import { getEnv, isDev } from '../../../lib/env';
import { one } from '../../../lib/db';
import { backTo, withMsg } from '../../../lib/back';
import { euro } from '../../../lib/pricing';
import { paymentPaid, remindPayment, subscriptionRenewed, subscriptionTerms } from '../../../lib/workflow';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return redirect('/login', 303);
  const back = backTo(request, '/admin/factures');
  const go = (k: 'ok' | 'erreur', m: string) => redirect(withMsg(back, k, m), 303);
  const f = await request.formData();
  const action = String(f.get('action') || '');
  try {
    if (action === 'remind') {
      await remindPayment(env, String(f.get('id') || ''));
      return go('ok', 'Rappel envoyé au client.');
    }
    // a payment received outside Stripe (bank transfer, cash): the founder confirms it by hand
    if (action === 'mark_paid') {
      const pay = await one<any>(env, 'SELECT * FROM payments WHERE id = ?', String(f.get('id') || ''));
      if (!pay) return go('erreur', 'Paiement introuvable.');
      await paymentPaid(env, pay.id, 'manuel');
      return go('ok', `Paiement de ${euro(pay.amount)} validé.`);
    }
    if (!isDev(env)) return go('erreur', 'Simulation réservée au mode test.');
    if (action === 'simulate') {
      const pay = await one<any>(env, 'SELECT * FROM payments WHERE id = ?', String(f.get('id') || ''));
      if (!pay) return go('erreur', 'Paiement introuvable.');
      await paymentPaid(env, pay.id, 'test-admin');
      return go('ok', `Mode test : paiement de ${euro(pay.amount)} simulé.`);
    }
    if (action === 'simulate_month') {
      const p = await one<any>(env, 'SELECT * FROM projects WHERE id = ?', String(f.get('project') || ''));
      if (!p) return go('erreur', 'Commande introuvable.');
      const t = subscriptionTerms(p);
      await subscriptionRenewed(env, p.id, t.amount, `test-${Date.now()}`);
      return go('ok', `Mode test : période de Tranquillité (${euro(t.amount)} par ${t.billing}) simulée.`);
    }
    return go('erreur', 'Action inconnue.');
  } catch (e: any) {
    return go('erreur', e?.message || 'Erreur.');
  }
};
