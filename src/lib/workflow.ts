// The studio's process, step by step. Every change of status goes through here, so the
// client dashboard, the admin space and the agents always see the same truth.
//
// Project status:
//   brouillon → demande → (changement_apercu ↔) apercu_pret → apercu_valide [acompte]
//   → en_finalisation → (final_corrections ↔) final_pret → final_valide [solde] → mise_en_ligne → livre
//
// Tasks:
//   stage 'agents'     = work for the AI agents (status a_faire / en_cours)
//   stage 'validation' = waits for the founder's click (status en_attente / plus_tard), lane urgent or normal
//   stage 'info'       = for information only
//   stage 'done'       = finished
import type { Env } from './env';
import { siteUrl } from './env';
import { one, all, run, uid, now, parseObj } from './db';
import { mail, sendEmail } from './email';
import { PLANS, isPlan, deposit, balance, euro, EXTRA_CORRECTION, FREE_CORRECTIONS, SUBSCRIPTION } from './pricing';

export const STATUS_LABEL: Record<string, string> = {
  brouillon: 'Compte à confirmer',
  demande: 'Aperçu en préparation',
  changement_apercu: 'Aperçu en cours d\'ajustement',
  apercu_pret: 'Aperçu à découvrir',
  apercu_valide: 'Acompte à régler',
  en_finalisation: 'Finalisation en cours',
  final_corrections: 'Corrections en cours',
  final_pret: 'Site final à vérifier',
  final_valide: 'Solde à régler',
  mise_en_ligne: 'Mise en ligne en cours',
  livre: 'En ligne',
};

/** The 4 steps the client sees (the detailed status stays underneath). */
export const STEPS = ['Commande validée', 'Maquette en cours', 'Révisions', 'En ligne'];
export const STEP_HINT = [
  'Votre demande est reçue. Vous découvrez votre aperçu gratuit, puis l\'acompte de 50 % lance la création.',
  'Nous construisons toutes les pages de votre site.',
  'Vous vérifiez votre site : 2 séries de corrections sont incluses. Le solde de 50 % lance la mise en ligne.',
  'Votre site est publié à votre nom.',
];
export function stepIndex(status: string) {
  switch (status) {
    case 'brouillon': case 'demande': case 'changement_apercu': case 'apercu_pret': case 'apercu_valide': return 0;
    case 'en_finalisation': return 1;
    case 'final_corrections': case 'final_pret': case 'final_valide': return 2;
    default: return 3;
  }
}
export const SUB_LABEL: Record<string, string> = {
  actif: 'Actif', a_activer: 'À activer', impaye: 'Paiement en échec', resilie: 'Résilié', aucun: 'Non souscrit',
};

export const AGENT_FOR: Record<string, string> = {
  apercu: 'Designer + Développeur',
  final: 'Rédacteur + Designer + Développeur',
  livraison: 'Contrôleur et livreur',
  modification: 'Modifications',
};

const RESULT_TITLE: Record<string, string> = {
  apercu: 'Aperçu prêt à envoyer au client',
  final: 'Site final prêt à montrer au client',
  livraison: 'Site prêt : confirmer la mise en ligne',
  modification: 'Modification prête à publier',
};

// ---------- helpers ----------

export async function logEvent(env: Env, projectId: string | null, actor: string, message: string) {
  await run(env, 'INSERT INTO events (id, project_id, actor, message, created_at) VALUES (?, ?, ?, ?, ?)',
    uid('e_'), projectId, actor, message, now());
}

export async function addTask(env: Env, t: {
  project_id: string | null; kind: string; stage: string; status: string; title: string;
  lane?: string; summary?: string; agent?: string; payload?: any; result_url?: string | null;
}) {
  const id = uid('t_');
  await run(env,
    `INSERT INTO tasks (id, project_id, kind, stage, lane, status, title, summary, agent, payload, result_url, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, t.project_id, t.kind, t.stage, t.lane || 'normal', t.status, t.title, t.summary || '', t.agent || '',
    JSON.stringify(t.payload || {}), t.result_url || null, now(), now());
  return id;
}

const info = (env: Env, projectId: string | null, title: string, summary = '') =>
  addTask(env, { project_id: projectId, kind: 'info', stage: 'info', status: 'fait', title, summary });

const agentJob = (env: Env, projectId: string, kind: string, title: string, payload: any = {}, summary = '') =>
  addTask(env, { project_id: projectId, kind, stage: 'agents', status: 'a_faire', title, summary, agent: AGENT_FOR[kind], payload });

async function setStatus(env: Env, projectId: string, status: string, extra: Record<string, any> = {}) {
  const keys = Object.keys(extra);
  const sets = ['status = ?', 'updated_at = ?', ...keys.map((k) => `${k} = ?`)].join(', ');
  await run(env, `UPDATE projects SET ${sets} WHERE id = ?`, status, now(), ...keys.map((k) => extra[k]), projectId);
}

export const getProject = (env: Env, id: string) => one<any>(env, 'SELECT * FROM projects WHERE id = ?', id);
export const getClient = (env: Env, id: string) => one<any>(env, 'SELECT * FROM clients WHERE id = ?', id);
export const getTask = (env: Env, id: string) => one<any>(env, 'SELECT * FROM tasks WHERE id = ?', id);

async function clientOf(env: Env, project: any) {
  return (await getClient(env, project.client_id)) || { email: '', name: '' };
}

function brief(p: any) {
  const plan = isPlan(p.plan) ? PLANS[p.plan].name : p.plan;
  return `${plan} · thème ${p.theme} · ${p.sector || ''}`.trim();
}

// ---------- start ----------

/** A message received (contact form, client request, complaint, new account), shown in the admin "Messages". */
export async function addMessage(env: Env, m: {
  /** 'site' = message left on a client's own website (forwarded to the client, not shown in the studio spaces) */
  category: 'question' | 'plainte' | 'demande' | 'inscription' | 'site'; subject: string; body: string;
  project_id?: string | null; client_id?: string | null; tier?: string | null; name?: string; email?: string;
}) {
  await run(env,
    'INSERT INTO messages (id, project_id, client_id, category, tier, name, email, subject, body, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    uid('msg_'), m.project_id || null, m.client_id || null, m.category, m.tier || 'prospect', m.name || '', m.email || '',
    m.subject.slice(0, 200), m.body.slice(0, 5000), 'nouveau', now());
}

/** Called when the client confirms their e-mail: draft projects become requests that wait for the founder's OK. */
export async function startDraftProjects(env: Env, client: any) {
  const drafts = await all<any>(env, "SELECT * FROM projects WHERE client_id = ? AND status = 'brouillon'", client.id);
  for (const p of drafts) {
    await setStatus(env, p.id, 'demande');
    // the founder accepts the request first (one click), so the agents never work on spam
    await addTask(env, {
      project_id: p.id, kind: 'demande', stage: 'validation', status: 'en_attente',
      title: `Nouvelle demande — ${client.company || client.name}`, summary: brief(p),
    });
    await logEvent(env, p.id, 'client', 'Compte confirmé, demande envoyée');
    await addMessage(env, {
      category: 'inscription', project_id: p.id, client_id: client.id, tier: p.plan, name: client.name, email: client.email,
      subject: `Nouveau compte : ${client.company || client.name}`, body: `${brief(p)}\n\n${p.objective || ''}`,
    });
    const m = mail.requestReceived(env, client.name);
    await sendEmail(env, client.email, m.subject, m.html);
  }
}

/** The preview board generated from the client's answers (/apercu/<id>) is handed in as the agent's result. */
export async function autoPreview(env: Env, task: any) {
  if (!task || task.stage !== 'agents' || task.kind !== 'apercu') throw new Error('Cette tâche n\'est pas un aperçu.');
  await agentSubmit(env, task, `${siteUrl(env)}/apercu/${task.project_id}`,
    'Planche de présentation générée à partir de la configuration du client : accueil, entreprise, objectifs, typographie, couleurs, images.', 'studio');
}

/** Polite reminder for a payment that waits. */
export async function remindPayment(env: Env, paymentId: string) {
  const pay = await one<any>(env, 'SELECT * FROM payments WHERE id = ?', paymentId);
  if (!pay || pay.status === 'paye') throw new Error('Ce paiement n\'est plus en attente.');
  const p = await getProject(env, pay.project_id);
  const c = await clientOf(env, p);
  const m = mail.paymentReminder(env, c.name, PAY_LABEL[pay.kind] || pay.kind, euro(pay.amount));
  await sendEmail(env, c.email, m.subject, m.html);
  await run(env, 'UPDATE payments SET reminded_at = ? WHERE id = ?', now(), pay.id);
  await logEvent(env, p.id, 'toi', `Relance envoyée : ${PAY_LABEL[pay.kind] || pay.kind}`);
}

export const PAY_LABEL: Record<string, string> = {
  acompte: 'Acompte (50 %)', solde: 'Solde (50 %)', correction: 'Série de corrections supplémentaire', abonnement: 'Tranquillité (mensuel)',
};

async function nextReceiptNo(env: Env) {
  const y = new Date().getFullYear();
  const r = await one<any>(env, "SELECT COUNT(*) AS n FROM payments WHERE receipt_no LIKE ?", `OCS-${y}-%`);
  return `OCS-${y}-${String((r?.n || 0) + 1).padStart(4, '0')}`;
}

/** A monthly subscription payment arrived (Stripe invoice, or simulated in test mode). */
export async function subscriptionRenewed(env: Env, projectId: string, amount: number, ref = '') {
  const p = await getProject(env, projectId);
  if (!p) return;
  if (ref && (await one(env, 'SELECT id FROM payments WHERE provider_ref = ?', ref))) return;
  await run(env, 'INSERT INTO payments (id, project_id, kind, amount, status, provider_ref, created_at, paid_at, receipt_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    uid('p_'), p.id, 'abonnement', amount, 'paye', ref, now(), now(), await nextReceiptNo(env));
  await run(env, "UPDATE projects SET sub_status = 'actif', updated_at = ? WHERE id = ?", now(), p.id);
  await logEvent(env, p.id, 'paiement', `abonnement payé : ${euro(amount)}`);
}

export async function subscriptionFailed(env: Env, projectId: string) {
  const p = await getProject(env, projectId);
  if (!p) return;
  const c = await clientOf(env, p);
  await run(env, "UPDATE projects SET sub_status = 'impaye', updated_at = ? WHERE id = ?", now(), p.id);
  await info(env, p.id, `Abonnement impayé — ${c.company || c.name}`, 'Stripe retente le paiement automatiquement. Rappel envoyé au client.');
  const m = mail.paymentReminder(env, c.name, 'Abonnement Tranquillité', euro(SUBSCRIPTION.monthly));
  await sendEmail(env, c.email, m.subject, m.html);
  await logEvent(env, p.id, 'paiement', 'Paiement de l\'abonnement refusé');
}

export async function subscriptionCancelled(env: Env, projectId: string) {
  await run(env, "UPDATE projects SET sub_status = 'resilie', updated_at = ? WHERE id = ?", now(), projectId);
  await info(env, projectId, 'Abonnement résilié', 'Le site reste en ligne et appartient au client.');
  await logEvent(env, projectId, 'paiement', 'Abonnement résilié');
}

// ---------- agents ----------

/** An agent (or the founder, by hand) hands in its work: it lands in the validation box. */
export async function agentSubmit(env: Env, task: any, url: string, summary: string, actor = 'agent') {
  if (!task || task.stage !== 'agents') throw new Error('Cette tâche n\'attend pas de résultat.');
  await run(env, "UPDATE tasks SET stage = 'done', status = 'fait', result_url = ?, updated_at = ? WHERE id = ?", url, now(), task.id);
  await addTask(env, {
    project_id: task.project_id, kind: task.kind, stage: 'validation', status: 'en_attente',
    title: RESULT_TITLE[task.kind] || task.title, summary: summary || task.summary, agent: task.agent,
    payload: { ...parseObj(task.payload), source: task.id, original_title: task.title }, result_url: url,
  });
  await logEvent(env, task.project_id, actor, `Travail rendu : ${task.title}`);
}

export async function agentStart(env: Env, task: any) {
  if (task?.stage === 'agents') await run(env, "UPDATE tasks SET status = 'en_cours', updated_at = ? WHERE id = ?", now(), task.id);
}

// ---------- founder's decisions ----------

export async function validateTask(env: Env, task: any, note = '') {
  if (!task || task.stage !== 'validation') throw new Error('Rien à valider.');
  const p = task.project_id ? await getProject(env, task.project_id) : null;
  const c = p ? await clientOf(env, p) : null;
  const url = task.result_url || '';
  switch (task.kind) {
    case 'demande': {
      await agentJob(env, p.id, 'apercu', `Aperçu gratuit — ${c.company || c.name}`,
        { theme: p.theme, colors: p.colors, instruction: note || undefined }, brief(p) + (note ? ` · Consigne : ${note}` : ''));
      await logEvent(env, p.id, 'toi', 'Demande acceptée, aperçu lancé');
      break;
    }
    case 'apercu': {
      await setStatus(env, p.id, 'apercu_pret', { preview_url: url });
      const m = mail.previewReady(env, c.name);
      await sendEmail(env, c.email, m.subject, m.html);
      break;
    }
    case 'final': {
      await setStatus(env, p.id, 'final_pret', { final_url: url });
      const m = mail.finalReady(env, c.name);
      await sendEmail(env, c.email, m.subject, m.html);
      break;
    }
    case 'livraison': {
      // the site belongs to the client; Tranquillité starts now if they chose it when ordering
      await setStatus(env, p.id, 'livre', { live_url: url, sub_status: p.sub_wanted ? 'a_activer' : 'aucun' });
      if (p.sub_wanted) await subscriptionPayment(env, p);
      const m = mail.delivered(env, url, env.TUTORIAL_URL);
      await sendEmail(env, c.email, m.subject, m.html);
      await info(env, p.id, 'Site livré', p.sub_wanted ? `Tranquillité à activer : ${euro(SUBSCRIPTION.monthly)} par mois` : 'Sans abonnement : le site est remis au client.');
      break;
    }
    case 'modification': {
      const title = parseObj(task.payload).original_title || task.title;
      const m = mail.requestDone(env, title, url || undefined);
      await sendEmail(env, c.email, m.subject, m.html);
      break;
    }
  }
  await run(env, "UPDATE tasks SET stage = 'done', status = 'valide', updated_at = ? WHERE id = ?", now(), task.id);
  await logEvent(env, task.project_id, 'toi', `Validé : ${task.title}`);
}

export async function correctTask(env: Env, task: any, text: string) {
  if (!task || task.stage !== 'validation') throw new Error('Rien à corriger.');
  // on a new request, "Corriger" means: accept it, with an instruction for the agents
  if (task.kind === 'demande') return validateTask(env, task, text);
  await run(env, "UPDATE tasks SET stage = 'done', status = 'corrige', updated_at = ? WHERE id = ?", now(), task.id);
  const payload = parseObj(task.payload);
  await agentJob(env, task.project_id, task.kind, `${payload.original_title || task.title} (à corriger)`,
    { ...payload, instruction: text, previous_url: task.result_url }, `Correction demandée : ${text}`);
  await logEvent(env, task.project_id, 'toi', `Corrigé : ${task.title} → ${text}`);
}

export async function laterTask(env: Env, task: any) {
  await run(env, "UPDATE tasks SET status = 'plus_tard', updated_at = ? WHERE id = ?", now(), task.id);
}

export async function replyTask(env: Env, task: any, text: string) {
  const p = task.project_id ? await getProject(env, task.project_id) : null;
  const to = p ? (await clientOf(env, p)).email : parseObj(task.payload).email;
  if (to) {
    const m = mail.reply(env, text);
    await sendEmail(env, to, m.subject, m.html);
  }
  await run(env, "UPDATE tasks SET stage = 'done', status = 'valide', updated_at = ? WHERE id = ?", now(), task.id);
  await logEvent(env, task.project_id, 'toi', `Réponse envoyée : ${text.slice(0, 80)}`);
}

// ---------- Tranquillité subscription ----------

/** The pending first month of Tranquillité (created once): paying it starts the Stripe subscription. */
export async function subscriptionPayment(env: Env, p: any) {
  const open = await one<any>(env, "SELECT * FROM payments WHERE project_id = ? AND kind = 'abonnement' AND status = 'en_attente'", p.id);
  if (open) return open;
  const id = uid('p_');
  await run(env, 'INSERT INTO payments (id, project_id, kind, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id, p.id, 'abonnement', SUBSCRIPTION.monthly, 'en_attente', now());
  return one<any>(env, 'SELECT * FROM payments WHERE id = ?', id);
}

/** Client: wants Tranquillité. Before launch it is noted for the launch; after launch the first month is asked. */
export async function wantSubscription(env: Env, p: any, on: boolean) {
  if (p.status !== 'livre') {
    await run(env, 'UPDATE projects SET sub_wanted = ?, updated_at = ? WHERE id = ?', on ? 1 : 0, now(), p.id);
    await logEvent(env, p.id, 'client', on ? 'Option Tranquillité choisie' : 'Option Tranquillité retirée');
    return null;
  }
  if (!on) throw new Error('Pour arrêter Tranquillité, écrivez-nous : l\'arrêt prend effet à la fin du mois payé.');
  if (p.sub_status === 'actif') throw new Error('Tranquillité est déjà active.');
  await run(env, "UPDATE projects SET sub_wanted = 1, sub_status = 'a_activer', updated_at = ? WHERE id = ?", now(), p.id);
  await logEvent(env, p.id, 'client', 'Activation de Tranquillité demandée');
  return subscriptionPayment(env, p);
}

// ---------- founder's direct actions (admin) ----------

export async function adminSetStatus(env: Env, p: any, status: string) {
  if (!(status in STATUS_LABEL)) throw new Error('Statut inconnu.');
  await setStatus(env, p.id, status);
  await logEvent(env, p.id, 'toi', `Statut changé : ${STATUS_LABEL[status]}`);
}

/** Turns Tranquillité on or off by hand (e.g. paid by bank transfer, or stopped on request). */
export async function adminSetSubscription(env: Env, p: any, on: boolean) {
  await run(env, 'UPDATE projects SET sub_status = ?, sub_wanted = ?, sub_started_at = COALESCE(sub_started_at, ?), updated_at = ? WHERE id = ?',
    on ? 'actif' : 'resilie', on ? 1 : 0, on ? now() : null, now(), p.id);
  await logEvent(env, p.id, 'toi', on ? 'Tranquillité activée' : 'Tranquillité désactivée');
}

/** A modification ticket done by the founder directly: closed and the client is told. */
export async function closeTicket(env: Env, task: any, note = '') {
  if (!task || task.kind !== 'modification' || task.stage === 'done') throw new Error('Cette demande est déjà traitée.');
  await run(env, "UPDATE tasks SET stage = 'done', status = 'valide', updated_at = ? WHERE id = ?", now(), task.id);
  // the agents' twin of a ticket in validation is closed too
  const src = parseObj(task.payload).source;
  if (src) await run(env, "UPDATE tasks SET stage = 'done', status = 'fait' WHERE id = ?", src);
  const p = await getProject(env, task.project_id);
  const c = await clientOf(env, p);
  const title = parseObj(task.payload).original_title || task.title;
  const m = mail.requestDone(env, title + (note ? ` — ${note}` : ''), p?.live_url || undefined);
  await sendEmail(env, c.email, m.subject, m.html);
  await logEvent(env, task.project_id, 'toi', `Demande traitée : ${title}`);
}

// ---------- client actions ----------

export async function approvePreview(env: Env, p: any) {
  if (p.status !== 'apercu_pret') throw new Error('Aucun aperçu à valider.');
  await setStatus(env, p.id, 'apercu_valide');
  const exists = await one(env, "SELECT id FROM payments WHERE project_id = ? AND kind = 'acompte'", p.id);
  if (!exists) {
    await run(env, 'INSERT INTO payments (id, project_id, kind, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      uid('p_'), p.id, 'acompte', deposit(p.site_price), 'en_attente', now());
  }
  await info(env, p.id, 'Aperçu validé par le client', `Acompte attendu : ${euro(deposit(p.site_price))}`);
  await logEvent(env, p.id, 'client', 'Aperçu validé');
}

export async function requestPreviewChange(env: Env, p: any, text: string) {
  if (p.status !== 'apercu_pret') throw new Error('Aucun aperçu en cours.');
  await setStatus(env, p.id, 'changement_apercu', { preview_changes: (p.preview_changes || 0) + 1 });
  await agentJob(env, p.id, 'apercu', 'Ajuster l\'aperçu', { instruction: text, previous_url: p.preview_url }, `Le client demande : ${text}`);
  await logEvent(env, p.id, 'client', `Changement d'aperçu demandé : ${text}`);
}

export async function approveFinal(env: Env, p: any) {
  if (p.status !== 'final_pret') throw new Error('Aucun site final à valider.');
  await setStatus(env, p.id, 'final_valide');
  const exists = await one(env, "SELECT id FROM payments WHERE project_id = ? AND kind = 'solde'", p.id);
  if (!exists) {
    await run(env, 'INSERT INTO payments (id, project_id, kind, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      uid('p_'), p.id, 'solde', balance(p.site_price), 'en_attente', now());
  }
  await info(env, p.id, 'Site final validé par le client', `Solde attendu : ${euro(balance(p.site_price))}`);
  await logEvent(env, p.id, 'client', 'Site final validé');
}

export async function requestFinalCorrection(env: Env, p: any, text: string) {
  if (p.status !== 'final_pret') throw new Error('Aucun site final en cours.');
  const used = (p.corrections_used || 0) + 1;
  await setStatus(env, p.id, 'final_corrections', { corrections_used: used });
  if (used > FREE_CORRECTIONS) {
    await run(env, 'INSERT INTO payments (id, project_id, kind, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      uid('p_'), p.id, 'correction', EXTRA_CORRECTION, 'en_attente', now());
  }
  await agentJob(env, p.id, 'final', `Corrections n° ${used}`, { instruction: text, previous_url: p.final_url }, `Le client demande : ${text}`);
  await logEvent(env, p.id, 'client', `Corrections n° ${used} : ${text}`);
}

export async function paymentPaid(env: Env, paymentId: string, ref = '') {
  const pay = await one<any>(env, 'SELECT * FROM payments WHERE id = ?', paymentId);
  if (!pay || pay.status === 'paye') return;
  await run(env, "UPDATE payments SET status = 'paye', paid_at = ?, provider_ref = ?, receipt_no = ? WHERE id = ?",
    now(), ref, await nextReceiptNo(env), paymentId);
  const p = await getProject(env, pay.project_id);
  const c = await clientOf(env, p);
  if (pay.kind === 'abonnement') {
    await run(env, "UPDATE projects SET sub_status = 'actif', sub_started_at = COALESCE(sub_started_at, ?), updated_at = ? WHERE id = ?", now(), now(), p.id);
    await info(env, p.id, `Abonnement activé : ${euro(pay.amount)} / mois`, c.company || c.name);
  } else if (pay.kind === 'acompte') {
    await setStatus(env, p.id, 'en_finalisation');
    await agentJob(env, p.id, 'final', `Finaliser le site — ${c.company || c.name}`, {}, brief(p));
    await info(env, p.id, `Acompte reçu : ${euro(pay.amount)}`, c.company || c.name);
    const m = mail.depositReceived(env, c.name, euro(pay.amount));
    await sendEmail(env, c.email, m.subject, m.html);
  } else if (pay.kind === 'solde') {
    await setStatus(env, p.id, 'mise_en_ligne');
    await agentJob(env, p.id, 'livraison', `Mettre en ligne — ${c.company || c.name}`, { domain: p.domain }, brief(p));
    await info(env, p.id, `Solde reçu : ${euro(pay.amount)}`, c.company || c.name);
    const m = mail.balanceReceived(env, euro(pay.amount));
    await sendEmail(env, c.email, m.subject, m.html);
  } else {
    await info(env, p.id, `Paiement reçu : ${euro(pay.amount)} (${pay.kind})`, c.company || c.name);
  }
  await logEvent(env, p.id, 'paiement', `${pay.kind} payé : ${euro(pay.amount)}`);
}

/** A modification ticket (Tranquillité subscribers only): handled within 24 h. */
export async function clientRequest(env: Env, p: any, title: string, details: Record<string, string>) {
  if (p.status !== 'livre') throw new Error('Les demandes de modification s\'ouvrent une fois le site en ligne.');
  if (p.sub_status !== 'actif') throw new Error('Les modifications illimitées sont incluses dans Tranquillité. Activez-la depuis votre tableau de bord.');
  const summary = Object.entries(details).filter(([, v]) => v).map(([k, v]) => `${k} : ${v}`).join(' · ');
  await agentJob(env, p.id, 'modification', title, details, summary);
  await logEvent(env, p.id, 'client', `Modification demandée : ${title}`);
  const c = await clientOf(env, p);
  await addMessage(env, {
    category: 'demande', project_id: p.id, client_id: p.client_id, tier: p.plan, name: c.name, email: c.email,
    subject: `Modification : ${title}`, body: summary,
  });
}

export async function clientUrgent(env: Env, p: any, client: any, text: string) {
  await addTask(env, {
    project_id: p?.id || null, kind: 'urgent', stage: 'validation', lane: 'urgent', status: 'en_attente',
    title: `Problème signalé — ${client.company || client.name}`, summary: text, payload: { email: client.email },
  });
  const m = mail.urgentAck(env);
  await sendEmail(env, client.email, m.subject, m.html);
  await logEvent(env, p?.id || null, 'client', `Problème signalé : ${text}`);
  await addMessage(env, {
    category: 'plainte', project_id: p?.id, client_id: client.id, tier: p?.plan, name: client.name, email: client.email,
    subject: `Problème signalé — ${client.company || client.name}`, body: text,
  });
}
