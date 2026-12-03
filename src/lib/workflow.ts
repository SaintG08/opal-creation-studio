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
//   agent_id           = the named agent in charge (src/lib/agents.ts); empty = shared queue
//
// Tranquillité (projects.sub_status):
//   aucun → a_activer → actif ↔ impaye ; actif → resiliation_prevue (end of the paid month) → resilie
import type { Env } from './env';
import { siteUrl } from './env';
import { one, all, run, uid, now, parseObj } from './db';
import { mail, sendEmail } from './email';
import { PLANS, isPlan, isBilling, deposit, balance, euro, EXTRA_CORRECTION, FREE_CORRECTIONS, SUBSCRIPTION, SUBSCRIPTIONS, subscriptionPrice, upgradeQuote, BILLING_SHORT, type Billing, type PlanId } from './pricing';
import { jobFilter, taskVisibleTo, type AgentIdentity } from './agents';
import { cancelSubscriptionAtPeriodEnd, cancelSubscriptionNow, resumeSubscription, stripeEnabled, updateSubscriptionPrice } from './stripe';
import { createPublication } from './publish';
import { nextPlan, pagesUsedThisQuarter, exportOpen } from './requests';

const NB = ' ';
import { nextPeriodEnd, STUDIO_TZ } from './finance';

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
  actif: 'Actif', a_activer: 'À activer', impaye: 'Paiement en échec', resiliation_prevue: 'Résiliation prévue', resilie: 'Résilié', aucun: 'Non souscrit',
};
/** Tranquillité is running (paid for), including when it stops at the end of the month. */
export const subActive = (status: string | null | undefined) => status === 'actif' || status === 'resiliation_prevue';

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
  lane?: string; summary?: string; agent?: string; payload?: any; result_url?: string | null; agent_id?: string | null;
}) {
  const id = uid('t_');
  await run(env,
    `INSERT INTO tasks (id, project_id, kind, stage, lane, status, title, summary, agent, payload, result_url, agent_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, t.project_id, t.kind, t.stage, t.lane || 'normal', t.status, t.title, t.summary || '', t.agent || '',
    JSON.stringify(t.payload || {}), t.result_url || null, t.agent_id || null, now(), now());
  return id;
}

const info = (env: Env, projectId: string | null, title: string, summary = '') =>
  addTask(env, { project_id: projectId, kind: 'info', stage: 'info', status: 'fait', title, summary });

/**
 * Who gets a new job of the project: the dossier's agent, else `hint` (the agent whose work is being
 * corrected), else the last agent who did this kind of job on the project. Deactivated agents are skipped;
 * with nobody, the job waits in the shared queue.
 */
async function assigneeFor(env: Env, projectId: string, kind: string, hint: string | null): Promise<string | null> {
  const p = await one<any>(env, 'SELECT agent_id FROM projects WHERE id = ?', projectId);
  const last = await one<any>(env,
    "SELECT agent_id FROM tasks WHERE project_id = ? AND kind = ? AND agent_id IS NOT NULL AND agent_id <> '' ORDER BY created_at DESC LIMIT 1", projectId, kind);
  for (const id of [p?.agent_id, hint, last?.agent_id]) {
    if (id && (await one(env, 'SELECT id FROM agents WHERE id = ? AND active = 1', id))) return id as string;
  }
  return null;
}

async function agentJob(env: Env, projectId: string, kind: string, title: string, payload: any = {}, summary = '', hint: string | null = null) {
  const agent_id = await assigneeFor(env, projectId, kind, hint);
  return addTask(env, { project_id: projectId, kind, stage: 'agents', status: 'a_faire', title, summary, agent: AGENT_FOR[kind], payload, agent_id });
}

const dateFr = (ms: number) =>
  new Date(ms).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: STUDIO_TZ });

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
  acompte: 'Acompte (50 %)', solde: 'Solde (50 %)', correction: 'Série de corrections supplémentaire', abonnement: 'Tranquillité', upgrade: 'Changement de formule',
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
  // a renewal means Stripe kept the subscription running: any planned end is gone
  await run(env, "UPDATE projects SET sub_status = 'actif', sub_cancel_at = NULL, sub_ended_at = NULL, sub_unpaid_at = NULL, updated_at = ? WHERE id = ?", now(), p.id);
  await logEvent(env, p.id, 'paiement', `abonnement payé : ${euro(amount)}`);
}

export async function subscriptionFailed(env: Env, projectId: string) {
  const p = await getProject(env, projectId);
  if (!p) return;
  const c = await clientOf(env, p);
  // the first failed day stays until it is paid: the founder sees « impayé depuis N jours »
  await run(env, "UPDATE projects SET sub_status = 'impaye', sub_unpaid_at = COALESCE(sub_unpaid_at, ?), updated_at = ? WHERE id = ?", now(), now(), p.id);
  await info(env, p.id, `Abonnement impayé — ${c.company || c.name}`, 'Stripe retente le paiement automatiquement. Rappel envoyé au client.');
  const m = mail.paymentReminder(env, c.name, subscriptionTerms(p).label, euro(subscriptionTerms(p).amount));
  await sendEmail(env, c.email, m.subject, m.html);
  await logEvent(env, p.id, 'paiement', 'Paiement de l\'abonnement refusé');
}

/** The subscription has ended (Stripe customer.subscription.deleted, or a planned end reached). Safe to call twice. */
export async function subscriptionCancelled(env: Env, projectId: string) {
  const p = await getProject(env, projectId);
  if (!p || p.sub_status === 'resilie') return;
  await run(env, "UPDATE projects SET sub_status = 'resilie', sub_ended_at = ?, sub_cancel_at = NULL, sub_unpaid_at = NULL, updated_at = ? WHERE id = ?", now(), now(), projectId);
  const offline = await siteOffline(env, projectId);
  await info(env, projectId, 'Abonnement résilié', offline
    ? `Le site passe hors ligne. Le client garde son domaine (transfert sur demande) et le fichier de son site (${90} jours).`
    : 'Le client garde son domaine (transfert sur demande) et le fichier de son site.');
  await logEvent(env, projectId, 'paiement', 'Abonnement résilié');
}

/** The end of a subscription takes the site offline (spec §3), when the studio holds its content. */
async function siteOffline(env: Env, projectId: string): Promise<boolean> {
  if (!(await one(env, 'SELECT project_id FROM site_content WHERE project_id = ?', projectId))) return false;
  await createPublication(env, projectId, 'offline');
  return true;
}

// ---------- agents ----------

/** The jobs waiting at the agents that this agent may see: its own, and the unassigned ones of its kinds
 *  (every job for the shared AGENT_TOKEN). Rows carry the project and client columns the agents need. */
export async function listAgentJobs(env: Env, agent: AgentIdentity, kind?: string | null) {
  const f = jobFilter(agent);
  return all<any>(env,
    `SELECT tasks.*, agents.name AS agent_name,
            projects.plan, projects.theme, projects.colors, projects.accent2, projects.layout, projects.logo_file_id,
            projects.pages, projects.features, projects.languages, projects.objective, projects.sector, projects.domain,
            projects.preview_url, projects.final_url, projects.inspiration,
            clients.name AS client_name, clients.company AS client_company, clients.lang AS client_lang
     FROM tasks LEFT JOIN projects ON projects.id = tasks.project_id LEFT JOIN clients ON clients.id = projects.client_id
     LEFT JOIN agents ON agents.id = tasks.agent_id
     WHERE tasks.stage = 'agents'${kind ? ' AND tasks.kind = ?' : ''}${f.sql} ORDER BY tasks.created_at`,
    ...(kind ? [kind] : []), ...f.args);
}

/**
 * An agent (or the founder, by hand) hands in its work: it lands in the validation box.
 * With `agent`, the job must be one it may see; the job and its validation keep the agent in charge.
 */
export async function agentSubmit(env: Env, task: any, url: string, summary: string, actor = 'agent', agent: AgentIdentity | null = null) {
  if (!task || task.stage !== 'agents') throw new Error('Cette tâche n\'attend pas de résultat.');
  if (agent && !taskVisibleTo(task, agent)) throw new Error('Cette tâche est attribuée à un autre agent.');
  const owner = task.agent_id || agent?.agentId || null;
  await run(env, "UPDATE tasks SET stage = 'done', status = 'fait', result_url = ?, agent_id = ?, updated_at = ? WHERE id = ?", url, owner, now(), task.id);
  await addTask(env, {
    project_id: task.project_id, kind: task.kind, stage: 'validation', status: 'en_attente',
    title: RESULT_TITLE[task.kind] || task.title, summary: summary || task.summary, agent: task.agent,
    payload: { ...parseObj(task.payload), source: task.id, original_title: task.title }, result_url: url, agent_id: owner,
  });
  await logEvent(env, task.project_id, actor, `Travail rendu : ${task.title}`);
}

/**
 * An agent takes a job: "en cours", and assigned to it if nobody had it. Without `agent` (shared token),
 * the job is only marked as started, as before.
 */
export async function agentStart(env: Env, task: any, agent: AgentIdentity | null = null) {
  if (task?.stage !== 'agents') return;
  if (agent && !taskVisibleTo(task, agent)) throw new Error('Cette tâche est attribuée à un autre agent.');
  const id = agent?.agentId ?? null;
  const r = await run(env,
    `UPDATE tasks SET status = 'en_cours', agent_id = COALESCE(NULLIF(agent_id, ''), ?), started_at = COALESCE(started_at, ?), updated_at = ?
     WHERE id = ? AND stage = 'agents' AND (? IS NULL OR agent_id IS NULL OR agent_id = '' OR agent_id = ?)`,
    id, now(), now(), task.id, id, id);
  // two agents on the same free job: the first one keeps it
  if (id && !r?.meta?.changes) throw new Error('Un autre agent vient de prendre cette tâche.');
  if (id && !task.agent_id) await logEvent(env, task.project_id, 'agent', `${agent!.name} prend la tâche\u00a0: ${task.title}`);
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
      // the site is online: Tranquillité (part of every plan) starts now, its first period is asked
      await setStatus(env, p.id, 'livre', { live_url: url, sub_status: 'a_activer', sub_wanted: 1, delivered_at: p.delivered_at || now() });
      await subscriptionPayment(env, p);
      const m = mail.delivered(env, url, env.TUTORIAL_URL);
      await sendEmail(env, c.email, m.subject, m.html);
      { const t = subscriptionTerms(p); await info(env, p.id, 'Site livré', `${t.label} à activer : ${euro(t.amount)} par ${BILLING_SHORT[t.billing]}`); }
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
  // the agent who did the work gets it back to correct
  await agentJob(env, task.project_id, task.kind, `${payload.original_title || task.title} (à corriger)`,
    { ...payload, instruction: text, previous_url: task.result_url }, `Correction demandée : ${text}`, task.agent_id || null);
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

export interface SubscriptionTerms { plan: PlanId; billing: Billing; amount: number; interval: 'month' | 'year'; label: string }

/** The subscription of a project: its plan's price, per month or per year as chosen at order time. */
export function subscriptionTerms(p: { plan?: string | null; billing?: string | null }): SubscriptionTerms {
  const plan: PlanId = p.plan && isPlan(p.plan) ? p.plan : 'opale';
  const billing: Billing = isBilling(p.billing) ? p.billing : 'mois';
  return {
    plan, billing, amount: subscriptionPrice(plan, billing), interval: billing === 'an' ? 'year' : 'month',
    label: `${SUBSCRIPTION.name} ${PLANS[plan].name} (${BILLING_SHORT[billing]})`,
  };
}

/** The pending first period of Tranquillité (created once): paying it starts the Stripe subscription. */
export async function subscriptionPayment(env: Env, p: any) {
  const open = await one<any>(env, "SELECT * FROM payments WHERE project_id = ? AND kind = 'abonnement' AND status = 'en_attente'", p.id);
  if (open) return open;
  const id = uid('p_');
  await run(env, 'INSERT INTO payments (id, project_id, kind, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id, p.id, 'abonnement', subscriptionTerms(p).amount, 'en_attente', now());
  return one<any>(env, 'SELECT * FROM payments WHERE id = ?', id);
}

/**
 * Client: Tranquillité on or off. It is part of every plan and starts at launch, so before launch there is
 * nothing to choose. After launch, "on" asks the first period (or withdraws a planned cancellation) and
 * "off" cancels at the end of the paid period (see requestSubscriptionCancel).
 */
export async function wantSubscription(env: Env, p: any, on: boolean) {
  if (p.status !== 'livre') {
    if (!on) throw new Error(SUB_BEFORE_LAUNCH);
    return null;
  }
  if (!on) {
    await requestSubscriptionCancel(env, p.id);
    return null;
  }
  if (p.sub_status === 'resiliation_prevue') {
    await undoSubscriptionCancel(env, p.id);
    return null;
  }
  if (p.sub_status === 'actif') throw new Error('Tranquillité est déjà active.');
  await run(env, "UPDATE projects SET sub_wanted = 1, sub_status = 'a_activer', updated_at = ? WHERE id = ?", now(), p.id);
  await logEvent(env, p.id, 'client', 'Activation de Tranquillité demandée');
  return subscriptionPayment(env, p);
}

export const SUB_BEFORE_LAUNCH = 'Tranquillité est comprise dans votre formule : elle démarre à la mise en ligne de votre site.';

export interface SubscriptionCancelResult {
  /** the new sub_status: resiliation_prevue (stops at endsAt), resilie (stopped now) or aucun (never started) */
  status: 'resiliation_prevue' | 'resilie' | 'aucun';
  /** last day of service (epoch ms) for resiliation_prevue, else null */
  endsAt: number | null;
  /** true when Stripe was not called (test mode, or a subscription paid outside Stripe) */
  simulated: boolean;
}

async function cancelMail(env: Env, p: any, lines: string[]) {
  const c = await clientOf(env, p);
  if (!c.email) return;
  const m = mail.subscriptionCancel(env, lines);
  await sendEmail(env, c.email, m.subject, m.html);
}

/**
 * Cancels Tranquillité from the client space (or by the founder, actor 'toi').
 * - actif: Stripe stops renewing (cancel_at_period_end, simulated without key); status resiliation_prevue
 *   until the end of the paid month, then resilie (webhook customer.subscription.deleted, or expireSubscriptions).
 * - impaye: stopped now, nothing is left to finish.
 * - a_activer: the first period is no longer asked (the site goes offline, see Task 15 of the plan).
 * - before launch: refused, the subscription is part of the plan.
 */
export async function requestSubscriptionCancel(env: Env, projectId: string, actor: 'client' | 'toi' = 'client'): Promise<SubscriptionCancelResult> {
  const p = await getProject(env, projectId);
  if (!p) throw new Error('Projet introuvable.');
  if (p.status !== 'livre') throw new Error(SUB_BEFORE_LAUNCH);
  const viaStripe = !!p.stripe_sub && stripeEnabled(env);

  if (p.sub_status === 'resiliation_prevue') {
    throw new Error(`La résiliation est déjà prévue${p.sub_cancel_at ? ` pour le ${dateFr(p.sub_cancel_at)}` : ''}.`);
  }
  if (p.sub_status === 'actif') {
    const r = viaStripe ? await cancelSubscriptionAtPeriodEnd(env, p.stripe_sub) : { simulated: true, endsAt: null };
    const endsAt = r.endsAt ?? nextPeriodEnd(p.sub_started_at, now(), subscriptionTerms(p).billing === 'an' ? 12 : 1);
    await run(env, "UPDATE projects SET sub_status = 'resiliation_prevue', sub_cancel_at = ?, updated_at = ? WHERE id = ?", endsAt, now(), p.id);
    const c = await clientOf(env, p);
    await info(env, p.id, `Tranquillité s'arrête le ${dateFr(endsAt)} — ${c.company || c.name}`, 'Résiliation à la fin du mois payé. Le site reste au client.');
    await logEvent(env, p.id, actor, `Résiliation de Tranquillité\u00a0: fin le ${dateFr(endsAt)}`);
    await cancelMail(env, p, [
      'Nous avons bien enregistré la résiliation de votre abonnement Tranquillité.',
      `Il reste actif jusqu'au ${dateFr(endsAt)}\u00a0: hébergement, sauvegardes et modifications continuent d'ici là. Aucun autre prélèvement ne suivra.`,
      'Votre site vous appartient. Vous pouvez réactiver Tranquillité à tout moment depuis votre espace client.',
    ]);
    return { status: 'resiliation_prevue', endsAt, simulated: r.simulated };
  }
  if (p.sub_status === 'impaye') {
    const r = viaStripe ? await cancelSubscriptionNow(env, p.stripe_sub) : { simulated: true, endsAt: null };
    await subscriptionCancelled(env, p.id);
    await logEvent(env, p.id, actor, 'Résiliation de Tranquillité (paiement en échec)');
    await cancelMail(env, p, [
      'Nous avons bien enregistré la résiliation de votre abonnement Tranquillité. Il s\'arrête aujourd\'hui et aucun prélèvement ne sera retenté.',
      'Votre site vous appartient. Vous pouvez réactiver Tranquillité à tout moment depuis votre espace client.',
    ]);
    return { status: 'resilie', endsAt: null, simulated: r.simulated };
  }
  if (p.sub_status === 'a_activer') {
    // never paid: the option is withdrawn and its first month is no longer asked
    // (status 'annule', not deleted: a checkout already opened can still complete and activate it)
    await run(env, "UPDATE payments SET status = 'annule' WHERE project_id = ? AND kind = 'abonnement' AND status = 'en_attente'", p.id);
    await run(env, "UPDATE projects SET sub_status = 'aucun', updated_at = ? WHERE id = ?", now(), p.id);
    await logEvent(env, p.id, actor, 'Première période de Tranquillité retirée');
    return { status: 'aucun', endsAt: null, simulated: !stripeEnabled(env) };
  }
  throw new Error('Aucun abonnement Tranquillité à résilier.');
}

/** Withdraws a planned cancellation: Tranquillité continues and renews as before. */
export async function undoSubscriptionCancel(env: Env, projectId: string, actor: 'client' | 'toi' = 'client') {
  const p = await getProject(env, projectId);
  if (!p || p.sub_status !== 'resiliation_prevue') throw new Error('Aucune résiliation en attente.');
  if (p.stripe_sub && stripeEnabled(env)) await resumeSubscription(env, p.stripe_sub);
  await run(env, "UPDATE projects SET sub_status = 'actif', sub_cancel_at = NULL, updated_at = ? WHERE id = ?", now(), p.id);
  await logEvent(env, p.id, actor, 'Résiliation de Tranquillité annulée\u00a0: l\'abonnement continue');
}

/**
 * Ends the subscriptions whose planned end has passed. Stripe normally says so through its webhook;
 * this covers test mode, subscriptions paid outside Stripe, and a missed webhook (one day of grace).
 * Cheap: call it when the admin or client pages load. Returns how many were ended.
 */
export async function expireSubscriptions(env: Env, nowMs = now()) {
  const due = await all<any>(env,
    "SELECT id, stripe_sub, sub_cancel_at FROM projects WHERE sub_status = 'resiliation_prevue' AND sub_cancel_at IS NOT NULL AND sub_cancel_at <= ?", nowMs);
  let n = 0;
  for (const p of due) {
    if (p.stripe_sub && stripeEnabled(env) && p.sub_cancel_at > nowMs - 86_400_000) continue;
    await subscriptionCancelled(env, p.id);
    n++;
  }
  return n;
}

// ---------- founder's direct actions (admin) ----------

export async function adminSetStatus(env: Env, p: any, status: string) {
  if (!(status in STATUS_LABEL)) throw new Error('Statut inconnu.');
  await setStatus(env, p.id, status, status === 'livre' && !p.delivered_at ? { delivered_at: now() } : {});
  await logEvent(env, p.id, 'toi', `Statut changé : ${STATUS_LABEL[status]}`);
}

/** Turns Tranquillité on or off by hand (e.g. paid by bank transfer, or stopped on request). */
export async function adminSetSubscription(env: Env, p: any, on: boolean) {
  if (on) {
    // a restart after an end opens a new period
    await run(env, `UPDATE projects SET sub_status = 'actif', sub_wanted = 1, sub_cancel_at = NULL,
      sub_started_at = CASE WHEN sub_started_at IS NULL OR sub_ended_at IS NOT NULL THEN ? ELSE sub_started_at END,
      sub_ended_at = NULL, updated_at = ? WHERE id = ?`, now(), now(), p.id);
  } else {
    await run(env, "UPDATE projects SET sub_status = 'resilie', sub_wanted = 0, sub_cancel_at = NULL, sub_ended_at = ?, updated_at = ? WHERE id = ?",
      now(), now(), p.id);
  }
  await logEvent(env, p.id, 'toi', on ? 'Tranquillité activée' : 'Tranquillité désactivée');
}

/** A modification ticket done by the founder directly: closed and the client is told. */
export async function closeTicket(env: Env, task: any, note = '') {
  if (!task || task.kind !== 'modification' || task.stage === 'done') throw new Error('Cette demande est déjà traitée.');
  // done by the founder: a job still at the agents no longer counts for the agent it was given to
  await run(env, `UPDATE tasks SET stage = 'done', status = 'valide', agent_id = CASE WHEN stage = 'agents' THEN NULL ELSE agent_id END,
    updated_at = ? WHERE id = ?`, now(), task.id);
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
    // a first start, or a restart after an end (which opens a new monthly period)
    await run(env, `UPDATE projects SET sub_status = 'actif', sub_wanted = 1, sub_cancel_at = NULL,
      sub_started_at = CASE WHEN sub_started_at IS NULL OR sub_ended_at IS NOT NULL THEN ? ELSE sub_started_at END,
      sub_ended_at = NULL, sub_unpaid_at = NULL, updated_at = ? WHERE id = ?`, now(), now(), p.id);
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
  } else if (pay.kind === 'upgrade' && isPlan(pay.plan_to)) {
    await applyUpgrade(env, p, pay.plan_to, pay.amount);
  } else {
    await info(env, p.id, `Paiement reçu : ${euro(pay.amount)} (${pay.kind})`, c.company || c.name);
  }
  await logEvent(env, p.id, 'paiement', `${pay.kind === 'upgrade' ? 'changement de formule' : pay.kind} payé : ${euro(pay.amount)}`);
}

/**
 * The client moves up a plan (spec §10): the pending payment of the difference of the site prices.
 * One open upgrade at a time; choosing another plan replaces it. Only once the site is online.
 */
export async function requestUpgrade(env: Env, p: any, to: string) {
  if (p.status !== 'livre') throw new Error('Le changement de formule s\'ouvre une fois votre site en ligne.');
  if (!isPlan(to) || !isPlan(p.plan)) throw new Error('Formule inconnue.');
  const q = upgradeQuote(p.plan, to);
  if (!q) throw new Error('Ici, vous passez à une formule supérieure. Pour une autre formule, écrivez-nous.');
  const open = await one<any>(env, "SELECT * FROM payments WHERE project_id = ? AND kind = 'upgrade' AND status = 'en_attente'", p.id);
  if (open && open.plan_to === to && open.amount === q.site) return open;
  if (open) await run(env, "UPDATE payments SET status = 'annule' WHERE id = ?", open.id);
  const id = uid('p_');
  await run(env, 'INSERT INTO payments (id, project_id, kind, amount, status, plan_to, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, p.id, 'upgrade', q.site, 'en_attente', to, now());
  await logEvent(env, p.id, 'client', `Passage en ${PLANS[to].name} demandé (${euro(q.site)})`);
  return one<any>(env, 'SELECT * FROM payments WHERE id = ?', id);
}

/** The upgrade is paid: new plan and subscription price (Stripe prorates), and the studio applies the new plan. */
async function applyUpgrade(env: Env, p: any, to: PlanId, amount: number) {
  const from = isPlan(p.plan) ? PLANS[p.plan].name : p.plan;
  const terms = subscriptionTerms({ plan: to, billing: p.billing });
  await run(env, 'UPDATE projects SET plan = ?, monthly_price = ?, site_price = COALESCE(site_price, 0) + ?, updated_at = ? WHERE id = ?',
    to, SUBSCRIPTIONS[to].monthly, amount, now(), p.id);
  if (p.stripe_sub && subActive(p.sub_status)) {
    try {
      await updateSubscriptionPrice(env, p.stripe_sub, { amount: terms.amount, interval: terms.interval, label: terms.label });
    } catch (e: any) {
      await info(env, p.id, 'Abonnement Stripe à mettre à jour à la main', `${terms.label}${NB}: ${e?.message || 'erreur Stripe'}`);
    }
  }
  await agentJob(env, p.id, 'modification', `Passage en ${PLANS[to].name}`, { Type: 'Formule', Page: 'Tout le site', Changement: `Passage de ${from} à ${PLANS[to].name}` },
    `Le client passe de ${from} à ${PLANS[to].name}${NB}: appliquer le design et les sections de la nouvelle formule.`);
  await logEvent(env, p.id, 'paiement', `Passage en ${PLANS[to].name}${NB}: nouvel abonnement ${euro(terms.amount)} (${BILLING_SHORT[terms.billing]})`);
}

/**
 * The founder marks a request (spec §9): « nouvelle_page » counts in the Diamant quota of the quarter;
 * « hors_formule » closes it and tells the client which plan covers it (or that it is quoted).
 */
export async function setRequestScope(env: Env, task: any, scope: 'nouvelle_page' | 'hors_formule') {
  if (!task || task.kind !== 'modification') throw new Error('Demande introuvable.');
  const root = (await one<any>(env, 'SELECT * FROM tasks WHERE id = ?', parseObj(task.payload).source || task.id)) || task;
  const p = await getProject(env, root.project_id);
  if (!p) throw new Error('Projet introuvable.');
  const title = parseObj(root.payload).original_title || root.title;
  await run(env, 'UPDATE tasks SET scope = ?, updated_at = ? WHERE id = ?', scope, now(), root.id);
  if (scope === 'nouvelle_page') {
    const rows = await all<any>(env, "SELECT kind, scope, created_at, title FROM tasks WHERE project_id = ? AND kind = 'modification'", p.id);
    const plan: PlanId = isPlan(p.plan) ? p.plan : 'quartz';
    await logEvent(env, p.id, 'toi', `Demande comptée comme nouvelle page${NB}: ${title}`);
    return { used: pagesUsedThisQuarter(rows, now()), quota: SUBSCRIPTIONS[plan].newPagesPerQuarter };
  }
  // closed with its agents' twin; a job at the agents no longer counts for the agent it was given to
  await run(env, `UPDATE tasks SET stage = 'done', status = 'hors_formule', agent_id = CASE WHEN stage = 'agents' THEN NULL ELSE agent_id END,
    updated_at = ? WHERE id = ? OR json_extract(payload, '$.source') = ?`, now(), root.id, root.id);
  const up = nextPlan(p.plan);
  const c = await clientOf(env, p);
  const m = mail.requestOutOfScope(env, title, up ? PLANS[up].name : null);
  await sendEmail(env, c.email, m.subject, m.html);
  await logEvent(env, p.id, 'toi', `Demande hors formule${NB}: ${title}`);
  return { used: 0, quota: 0 };
}

/** After a cancellation the client asks for their domain: a request the founder handles by hand (transfer code). */
export async function domainTransferRequest(env: Env, p: any) {
  if (!p.domain) throw new Error('Aucun nom de domaine n\'est enregistré pour votre site.');
  if (!exportOpen(p, now()) && !subActive(p.sub_status)) throw new Error('Écrivez-nous pour récupérer votre domaine.');
  const open = await one<any>(env, "SELECT id FROM tasks WHERE project_id = ? AND kind = 'modification' AND scope = 'domaine' AND stage != 'done'", p.id);
  if (open) throw new Error('Votre demande de transfert est déjà enregistrée.');
  const c = await clientOf(env, p);
  const details = { Type: 'Domaine', Page: 'Tout le site', Changement: `Transfert du domaine ${p.domain} : envoyer le code de transfert au client.` };
  const id = await addTask(env, {
    project_id: p.id, kind: 'modification', stage: 'validation', status: 'en_attente',
    title: `Transfert du domaine — ${c.company || c.name}`, summary: details.Changement, payload: details,
  });
  await run(env, "UPDATE tasks SET scope = 'domaine' WHERE id = ?", id);
  await logEvent(env, p.id, 'client', `Transfert du domaine ${p.domain} demandé`);
  await addMessage(env, {
    category: 'demande', project_id: p.id, client_id: p.client_id, tier: p.plan, name: c.name, email: c.email,
    subject: `Transfert du domaine ${p.domain}`, body: details.Changement,
  });
}

/** A modification ticket (Tranquillité subscribers only): one at a time, handled within 48 working hours. */
export async function clientRequest(env: Env, p: any, title: string, details: Record<string, string>) {
  if (p.status !== 'livre') throw new Error('Les demandes de modification s\'ouvrent une fois le site en ligne.');
  if (!subActive(p.sub_status)) throw new Error('Les demandes sont comprises dans Tranquillité. Activez-la depuis votre tableau de bord.');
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
