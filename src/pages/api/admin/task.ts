// The founder's buttons: Valider / Corriger / Plus tard / Répondre / Aperçu automatique.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { backTo, withMsg } from '../../../lib/back';
import { getTask, validateTask, correctTask, laterTask, replyTask, autoPreview, closeTicket, setRequestScope } from '../../../lib/workflow';

const NB = ' ';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return redirect('/login', 303);
  const f = await request.formData();
  const back = backTo(request, '/admin/production');
  const go = (k: 'ok' | 'erreur', m: string) => redirect(withMsg(back, k, m), 303);
  const task = await getTask(env, String(f.get('id') || ''));
  if (!task) return go('erreur', 'Tâche introuvable.');
  const text = String(f.get('text') || '').trim().slice(0, 2000);
  try {
    switch (f.get('action')) {
      case 'valider': await validateTask(env, task); return go('ok', `Validé : ${task.title}`);
      case 'corriger':
        if (!text) return go('erreur', 'Écrivez la correction.');
        await correctTask(env, task, text);
        return go('ok', task.kind === 'demande' ? 'Demande acceptée avec votre consigne.' : 'Renvoyé à l\'agent avec votre correction.');
      case 'plus_tard': await laterTask(env, task); return go('ok', 'Mis de côté.');
      case 'repondre':
        if (!text) return go('erreur', 'Écrivez votre réponse.');
        await replyTask(env, task, text); return go('ok', 'Réponse envoyée au client.');
      case 'traiter':
        await closeTicket(env, task, text); return go('ok', 'Demande marquée comme traitée : le client est prévenu.');
      case 'nouvelle_page': {
        const r = await setRequestScope(env, task, 'nouvelle_page');
        return r.used > r.quota
          ? go('erreur', `Comptée comme nouvelle page, mais le quota du trimestre est dépassé (${r.used} / ${r.quota})${NB}: celle-ci se fait sur devis.`)
          : go('ok', `Comptée comme nouvelle page (${r.used} / ${r.quota} ce trimestre).`);
      }
      case 'hors_formule':
        await setRequestScope(env, task, 'hors_formule');
        return go('ok', `Demande hors formule${NB}: le client est prévenu par e-mail.`);
      case 'auto_apercu':
        await autoPreview(env, task); return go('ok', 'Planche d\'aperçu générée : elle vous attend dans « À valider ».');
    }
    return go('erreur', 'Action inconnue.');
  } catch (e: any) {
    return go('erreur', e?.message || 'Erreur.');
  }
};
