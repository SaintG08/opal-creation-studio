// Everything a logged-in client can do from their dashboard.
import type { APIRoute } from 'astro';
import { getEnv, isDev, siteUrl } from '../../../lib/env';
import { one, run, now } from '../../../lib/db';
import { createCheckout, createSubscriptionCheckout, stripeEnabled } from '../../../lib/stripe';
import { euro, SUBSCRIPTION } from '../../../lib/pricing';
import {
  approvePreview, requestPreviewChange, approveFinal, requestFinalCorrection, paymentPaid,
  clientRequest, clientUrgent, logEvent, wantSubscription,
} from '../../../lib/workflow';

export const prerender = false;

const txt = (v: FormDataEntryValue | null, max = 2000) => String(v ?? '').trim().slice(0, max);

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const session = (locals as any).session;
  if (session?.role !== 'client') return redirect('/login', 303);
  const f = await request.formData();
  const action = txt(f.get('action'), 40);
  const p = await one<any>(env, 'SELECT * FROM projects WHERE id = ? AND client_id = ?', txt(f.get('project'), 60), session.client_id);
  const client = await one<any>(env, 'SELECT * FROM clients WHERE id = ?', session.client_id);
  const page = txt(f.get('back'), 60).startsWith('/dashboard') ? txt(f.get('back'), 60) : '/dashboard';
  const done = (msg: string) => redirect(`${page}?ok=${encodeURIComponent(msg)}`, 303);
  const fail = (msg: string) => redirect(`${page}?erreur=${encodeURIComponent(msg)}`, 303);
  if (!p) return fail('Projet introuvable.');

  /** Sends the client to Stripe for a pending payment (or simulates it in test mode). */
  const checkout = async (pay: any) => {
    if (stripeEnabled(env)) {
      const who = client.company || client.name;
      const url = pay.kind === 'abonnement'
        ? await createSubscriptionCheckout(env, {
          amount: pay.amount, label: `Opal Creation Studio — ${SUBSCRIPTION.name} (${who})`, paymentId: pay.id, projectId: p.id, email: client.email,
          successUrl: `${siteUrl(env)}/dashboard/factures?ok=${encodeURIComponent(`${SUBSCRIPTION.name} activée, merci !`)}`, cancelUrl: `${siteUrl(env)}/dashboard/factures`,
        })
        : await createCheckout(env, {
          amount: pay.amount, label: `Opal Creation Studio — ${pay.kind === 'acompte' ? 'Acompte 50 %' : pay.kind === 'solde' ? 'Solde 50 %' : 'Corrections'} (${who})`,
          paymentId: pay.id, email: client.email,
          successUrl: `${siteUrl(env)}/dashboard?ok=${encodeURIComponent('Paiement reçu, merci !')}`, cancelUrl: `${siteUrl(env)}/dashboard`,
        });
      return redirect(url, 303);
    }
    if (isDev(env)) {
      await paymentPaid(env, pay.id, 'test');
      return done(`Mode test : paiement de ${euro(pay.amount)} simulé.`);
    }
    return fail('Le paiement en ligne n\'est pas encore activé. Écrivez-nous.');
  };

  try {
    switch (action) {
      case 'approve_preview':
        await approvePreview(env, p);
        return done('Merci ! Réglez l\'acompte de 50 % pour lancer la création.');
      case 'change_preview': {
        const t = txt(f.get('text'));
        if (!t) return fail('Décrivez le changement souhaité.');
        await requestPreviewChange(env, p, t);
        return done('Demande envoyée : votre aperçu ajusté arrive bientôt.');
      }
      case 'approve_final':
        await approveFinal(env, p);
        return done('Merci ! Réglez le solde : votre site sera ensuite mis en ligne.');
      case 'correct_final': {
        const t = txt(f.get('text'));
        if (!t) return fail('Listez vos corrections.');
        await requestFinalCorrection(env, p, t);
        return done('Corrections envoyées : la nouvelle version arrive bientôt.');
      }
      case 'pay': {
        if (!f.get('cgv')) return fail('Merci d\'accepter les conditions générales de vente.');
        const pay = await one<any>(env, "SELECT * FROM payments WHERE id = ? AND project_id = ? AND status = 'en_attente'", txt(f.get('payment'), 60), p.id);
        if (!pay) return fail('Ce paiement n\'est plus en attente.');
        await logEvent(env, p.id, 'client', 'Conditions générales acceptées');
        return checkout(pay);
      }
      case 'subscription': {
        const on = f.get('on') === '1';
        if (on && p.status === 'livre' && !f.get('cgv')) return fail('Merci d\'accepter les conditions générales de vente.');
        const pay = await wantSubscription(env, p, on);
        if (pay) return checkout(pay);
        return done(on ? `${SUBSCRIPTION.name} sera activée à la mise en ligne de votre site.` : `Option ${SUBSCRIPTION.name} retirée.`);
      }
      case 'domain':
        await run(env, 'UPDATE projects SET domain = ?, updated_at = ? WHERE id = ?', txt(f.get('domain'), 120), now(), p.id);
        await logEvent(env, p.id, 'client', `Nom de domaine indiqué : ${txt(f.get('domain'), 120)}`);
        return done('Nom de domaine enregistré.');
      case 'urgent': {
        const t = txt(f.get('text'));
        if (!t) return fail('Décrivez le problème.');
        await clientUrgent(env, p, client, t);
        return done('Message transmis en priorité au studio.');
      }
      case 'request': {
        const d = txt(f.get('details'));
        if (!d) return fail('Décrivez le changement.');
        await clientRequest(env, p, `${txt(f.get('type'), 40) || 'Modification'} — ${txt(f.get('page'), 60) || 'site'}`,
          { Page: txt(f.get('page'), 60), Type: txt(f.get('type'), 40), Changement: d });
        return done('Demande envoyée : elle est traitée sous 24 h.');
      }
      default:
        return fail('Action inconnue.');
    }
  } catch (e: any) {
    return fail(e?.message || 'Une erreur est survenue.');
  }
};
