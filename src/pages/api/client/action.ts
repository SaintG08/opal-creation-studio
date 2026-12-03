// Everything a logged-in client can do from their dashboard. Each action answers with a redirect to the
// page it came from (field "back", always a /dashboard page) carrying ?ok= or ?erreur= for the flash message.
import type { APIRoute } from 'astro';
import { getEnv, isDev, siteUrl } from '../../../lib/env';
import { one, run, now } from '../../../lib/db';
import { createCheckout, createSubscriptionCheckout, stripeEnabled } from '../../../lib/stripe';
import { euro, SUBSCRIPTION, PLANS, isPlan } from '../../../lib/pricing';
import {
  approvePreview, requestPreviewChange, approveFinal, requestFinalCorrection, paymentPaid,
  clientRequest, clientUrgent, logEvent, wantSubscription, requestSubscriptionCancel, undoSubscriptionCancel, subscriptionTerms,
  requestUpgrade, domainTransferRequest,
} from '../../../lib/workflow';

export const prerender = false;

const NB = ' ';
const txt = (v: FormDataEntryValue | null, max = 2000) => String(v ?? '').trim().slice(0, max);
const dayFr = (ms: number) => new Date(ms).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
/** Only the client space's own pages are valid return addresses. */
const BACK = /^\/dashboard(\/(projet|demandes|factures|site|contenu))?$/;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const session = (locals as any).session;
  if (session?.role !== 'client') return redirect('/login', 303);
  const f = await request.formData();
  const action = txt(f.get('action'), 40);
  const p = await one<any>(env, 'SELECT * FROM projects WHERE id = ? AND client_id = ?', txt(f.get('project'), 60), session.client_id);
  const client = await one<any>(env, 'SELECT * FROM clients WHERE id = ?', session.client_id);
  const back = txt(f.get('back'), 60);
  const page = BACK.test(back) ? back : '/dashboard';
  const done = (msg: string) => redirect(`${page}?ok=${encodeURIComponent(msg)}`, 303);
  const fail = (msg: string) => redirect(`${page}?erreur=${encodeURIComponent(msg)}`, 303);
  if (!p || !client) return fail('Projet introuvable.');

  /** Sends the client to Stripe for a pending payment (or simulates it in test mode). */
  const checkout = async (pay: any) => {
    if (stripeEnabled(env)) {
      const who = client.company || client.name;
      const url = pay.kind === 'abonnement'
        ? await createSubscriptionCheckout(env, {
          amount: pay.amount, label: `Opal Creation Studio — ${subscriptionTerms(p).label} (${who})`, interval: subscriptionTerms(p).interval, paymentId: pay.id, projectId: p.id, email: client.email,
          successUrl: `${siteUrl(env)}/dashboard/factures?ok=${encodeURIComponent(`${SUBSCRIPTION.name} est activée, merci${NB}!`)}`, cancelUrl: `${siteUrl(env)}/dashboard/factures`,
        })
        : await createCheckout(env, {
          amount: pay.amount, label: `Opal Creation Studio — ${pay.kind === 'acompte' ? `Acompte 50${NB}%` : pay.kind === 'solde' ? `Solde 50${NB}%` : pay.kind === 'upgrade' ? `Passage en ${isPlan(pay.plan_to) ? PLANS[pay.plan_to].name : 'formule supérieure'}` : 'Corrections'} (${who})`,
          paymentId: pay.id, email: client.email,
          successUrl: `${siteUrl(env)}${page}?ok=${encodeURIComponent(`Paiement reçu, merci${NB}!`)}`, cancelUrl: `${siteUrl(env)}${page}`,
        });
      return redirect(url, 303);
    }
    if (isDev(env)) {
      await paymentPaid(env, pay.id, 'test');
      return done(`Mode test${NB}: paiement de ${euro(pay.amount)} simulé.`);
    }
    return fail(`Le paiement en ligne n'est pas encore activé. Écrivez-nous${NB}: nous vous envoyons les coordonnées bancaires.`);
  };

  try {
    switch (action) {
      case 'approve_preview':
        await approvePreview(env, p);
        return done(`Merci${NB}! Réglez l'acompte de 50${NB}% pour lancer la création.`);
      case 'change_preview': {
        const t = txt(f.get('text'));
        if (!t) return fail('Décrivez le changement souhaité.');
        await requestPreviewChange(env, p, t);
        return done(`Demande envoyée${NB}: votre aperçu ajusté arrive bientôt.`);
      }
      case 'approve_final':
        await approveFinal(env, p);
        return done(`Merci${NB}! Réglez le solde${NB}: votre site sera ensuite mis en ligne.`);
      case 'correct_final': {
        const t = txt(f.get('text'));
        if (!t) return fail('Listez vos corrections.');
        await requestFinalCorrection(env, p, t);
        return done(`Corrections envoyées${NB}: la nouvelle version arrive bientôt.`);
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
        if (on && p.status === 'livre' && p.sub_status !== 'resiliation_prevue' && !f.get('cgv')) return fail('Merci d\'accepter les conditions générales de vente.');
        const before = p.sub_status;
        const pay = await wantSubscription(env, p, on);
        if (pay) return checkout(pay);
        if (p.status !== 'livre') return done(`${SUBSCRIPTION.name} est comprise dans votre formule : elle démarrera à la mise en ligne de votre site.`);
        if (on && before === 'resiliation_prevue') return done(`Résiliation annulée${NB}: ${SUBSCRIPTION.name} continue comme avant.`);
        return done(on ? `${SUBSCRIPTION.name} est active.` : `Votre demande d'arrêt de ${SUBSCRIPTION.name} est enregistrée.`);
      }
      case 'cancel_subscription': {
        // the confirmation box (or the checkbox without JavaScript) sends confirm=1
        if (f.get('confirm') !== '1') return fail('Confirmez la résiliation pour l\'enregistrer.');
        const r = await requestSubscriptionCancel(env, p.id, 'client');
        if (r.status === 'resiliation_prevue') {
          return done(`Résiliation enregistrée. ${SUBSCRIPTION.name} reste active jusqu'au ${dayFr(r.endsAt || now())}, sans autre prélèvement.`);
        }
        if (r.status === 'resilie') return done(`${SUBSCRIPTION.name} est arrêtée. Aucun prélèvement ne sera retenté.`);
        return done(`Option ${SUBSCRIPTION.name} retirée.`);
      }
      case 'resume_subscription':
        await undoSubscriptionCancel(env, p.id, 'client');
        return done(`Résiliation annulée${NB}: ${SUBSCRIPTION.name} continue comme avant.`);
      case 'domain': {
        const d = txt(f.get('domain'), 120).replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
        if (d && !/^[a-z0-9à-ÿ-]+(\.[a-z0-9à-ÿ-]+)+$/i.test(d)) return fail(`Ce nom de domaine ne semble pas valide. Exemple${NB}: monentreprise.be`);
        await run(env, 'UPDATE projects SET domain = ?, updated_at = ? WHERE id = ?', d, now(), p.id);
        await logEvent(env, p.id, 'client', d ? `Nom de domaine indiqué${NB}: ${d}` : 'Nom de domaine retiré');
        return done(d ? 'Nom de domaine enregistré.' : 'Nom de domaine retiré.');
      }
      case 'upgrade': {
        if (!f.get('cgv')) return fail('Merci d\'accepter les conditions générales de vente.');
        const pay = await requestUpgrade(env, p, txt(f.get('to'), 20));
        await logEvent(env, p.id, 'client', 'Conditions générales acceptées');
        return checkout(pay);
      }
      case 'domain_transfer':
        await domainTransferRequest(env, p);
        return done(`Demande de transfert envoyée${NB}: nous vous écrivons avec le code de transfert de votre domaine.`);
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
        return done(`Demande envoyée${NB}: elle est traitée sous 48${NB}h ouvrables.`);
      }
      default:
        return fail('Action inconnue.');
    }
  } catch (e: any) {
    return fail(e?.message || 'Une erreur est survenue.');
  }
};
