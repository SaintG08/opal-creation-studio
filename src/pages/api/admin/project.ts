// The founder's direct actions on a client's project: status, Tranquillité (on/off by hand, cancel at the end of
// the paid month, withdraw a planned cancellation), access to the delivered site.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { run, now } from '../../../lib/db';
import { backTo, withMsg } from '../../../lib/back';
import {
  getProject, adminSetStatus, adminSetSubscription, logEvent, STATUS_LABEL, requestSubscriptionCancel, undoSubscriptionCancel,
} from '../../../lib/workflow';
import { safeUrl } from '../../../lib/urls';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return redirect('/login', 303);
  const f = await request.formData();
  const back = backTo(request, '/admin/clients');
  const go = (k: 'ok' | 'erreur', m: string) => redirect(withMsg(back, k, m), 303);
  const p = await getProject(env, String(f.get('id') || ''));
  if (!p) return go('erreur', 'Commande introuvable.');
  try {
    switch (f.get('action')) {
      case 'status': {
        const s = String(f.get('status') || '');
        await adminSetStatus(env, p, s);
        return go('ok', `Statut : ${STATUS_LABEL[s]}`);
      }
      case 'subscription': {
        const on = f.get('on') === '1';
        await adminSetSubscription(env, p, on);
        return go('ok', on ? 'Tranquillité activée.' : 'Tranquillité arrêtée.');
      }
      case 'sub_cancel': {
        const r = await requestSubscriptionCancel(env, p.id, 'toi');
        const end = r.endsAt ? new Date(r.endsAt).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' }) : '';
        const msg = r.status === 'resiliation_prevue' ? `Résiliation enregistrée : Tranquillité s'arrête le ${end}.`
          : r.status === 'resilie' ? 'Tranquillité est arrêtée.' : 'L\'option Tranquillité est retirée.';
        return go('ok', `${msg}${r.simulated ? ' (sans appel à Stripe)' : ''}`);
      }
      case 'sub_resume': {
        await undoSubscriptionCancel(env, p.id, 'toi');
        return go('ok', 'Résiliation annulée : Tranquillité continue.');
      }
      case 'access': {
        const live = String(f.get('live_url') || '').trim();
        const url = live ? safeUrl(live) : null;
        if (live && !url) return go('erreur', 'Adresse du site invalide : elle doit commencer par https://.');
        await run(env, 'UPDATE projects SET live_url = COALESCE(?, live_url), access_notes = ?, updated_at = ? WHERE id = ?',
          url, String(f.get('access_notes') || '').slice(0, 1500), now(), p.id);
        await logEvent(env, p.id, 'toi', 'Accès au site mis à jour');
        return go('ok', 'Accès enregistrés : le client les voit dans son espace.');
      }
    }
    return go('erreur', 'Action inconnue.');
  } catch (e: any) {
    return go('erreur', e?.message || 'Erreur.');
  }
};
