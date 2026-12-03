// TEST MODE ONLY: fills the database with clearly fictional clients ("(démo)", @demo.opal.test)
// spread over 14 months, plus three named agents "(démo)", so the dashboard, finance and agent pages can be seen full. "clear" removes all of them.
import type { APIRoute } from 'astro';
import { getEnv, isDev, siteUrl } from '../../../lib/env';
import { uid } from '../../../lib/db';
import { subscriptionPrice, sitePrice, deposit, balance, type Billing } from '../../../lib/pricing';
import { backTo, withMsg } from '../../../lib/back';

export const prerender = false;

const DAY = 86400000;
const NAMES = [
  'Le Fournil Doré', 'Salon Iris', 'Menuiserie Vandenberghe', 'Café Pistache', 'Institut Lotus', 'Atelier Brique',
  'Pâtisserie Mirabelle', 'Barbier Saint-Gilles', 'Rénovation Dewit', 'Brasserie du Parvis', 'Fleurs de Flagey', 'Ostéo Ixelles',
  'Boucherie Peeters', 'Studio Yoga Lumière', 'Garage Mertens', 'Traiteur Saveurs', 'Coiffure Élan', 'Ébénisterie Claes',
  'Épicerie Fine Olive', 'Onglerie Perle', 'Plomberie Janssens', 'Glacier Sorbetto', 'Librairie Page 9', 'Kiné Forest',
  'Chocolaterie Noisette', 'Tattoo Encre Noire', 'Peinture Lambert', 'Restaurant Akira', 'Bijoux Opaline', 'Vélo Atelier Schaerbeek',
  'Torréfaction Grain', 'Esthétique Jade',
];
const FIRST = ['Sami', 'Léa', 'Nina', 'Tom', 'Inès', 'Lucas', 'Emma', 'Yanis', 'Sarah', 'Noah', 'Lina', 'Hugo'];
const SECTORS = ['boulangerie à Ixelles', 'salon de coiffure à Saint-Gilles', 'menuisier à Forest', 'café à Etterbeek', 'institut de beauté à Uccle', 'artisan à Anderlecht'];
const QUESTIONS = ['Combien coûte un site en 3 langues ?', 'Pouvez-vous reprendre mon site actuel ?', 'Le nom de domaine est-il compris ?', 'Quel délai pour un site Opale ?'];
const COMPLAINTS = ['Le formulaire de réservation ne s\'affiche plus sur téléphone.', 'Une photo est floue sur la page d\'accueil.', 'Les horaires en néerlandais ne sont pas à jour.'];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin' || !isDev(env)) return new Response('Interdit', { status: 403 });
  const back = backTo(request, '/admin');
  const action = String((await request.formData()).get('action') || '');
  const DEMO = "SELECT id FROM clients WHERE email LIKE '%@demo.opal.test'";
  const DEMO_P = `SELECT id FROM projects WHERE client_id IN (${DEMO})`;
  const DEMO_A = "SELECT id FROM agents WHERE name LIKE '% (démo)'";
  await env.DB.batch([
    // real work given to a demo agent goes back to the shared queue before the demo agents are removed
    `UPDATE tasks SET agent_id = NULL WHERE agent_id IN (${DEMO_A})`, `UPDATE projects SET agent_id = NULL WHERE agent_id IN (${DEMO_A})`,
    `DELETE FROM agents WHERE id IN (${DEMO_A})`,
    `DELETE FROM tasks WHERE project_id IN (${DEMO_P})`, `DELETE FROM payments WHERE project_id IN (${DEMO_P})`,
    `DELETE FROM events WHERE project_id IN (${DEMO_P})`, `DELETE FROM messages WHERE client_id IN (${DEMO}) OR email LIKE '%@demo.opal.test'`,
    `DELETE FROM projects WHERE client_id IN (${DEMO})`, `DELETE FROM clients WHERE email LIKE '%@demo.opal.test'`,
  ].map((s) => env.DB.prepare(s)));
  if (action === 'clear') return redirect(withMsg(back, 'ok', 'Données de démonstration effacées.'), 303);

  const now = Date.now();
  const st: any[] = [];
  const add = (sql: string, ...a: any[]) => st.push(env.DB.prepare(sql).bind(...a));
  let receipt = 0;
  const paid = (pid: string, kind: string, amount: number, at: number) => {
    if (at > now) return;
    add('INSERT INTO payments (id, project_id, kind, amount, status, provider_ref, created_at, paid_at, receipt_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      uid('p_'), pid, kind, amount, 'paye', 'demo', at - DAY, at, `DEMO-${String(++receipt).padStart(4, '0')}`);
  };
  const waiting = (pid: string, kind: string, amount: number, at: number) =>
    add('INSERT INTO payments (id, project_id, kind, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)', uid('p_'), pid, kind, amount, 'en_attente', at);
  const task = (pid: string, kind: string, stage: string, status: string, title: string, at: number, result?: string, payload: any = {}, done?: number,
    agentId: string | null = null, started: number | null = null) =>
    add('INSERT INTO tasks (id, project_id, kind, stage, lane, status, title, summary, agent, payload, result_url, created_at, updated_at, agent_id, started_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      uid('t_'), pid, kind, stage, kind === 'urgent' ? 'urgent' : 'normal', status, title, 'Données de démonstration', '', JSON.stringify(payload), result || null, at, done || at, agentId, started);
  // three named agents, so the Agents page shows workload and progress (their token cannot be used: it is not a real hash)
  const AGENTS = [
    { id: uid('ag_'), name: 'Iris (démo)', role: 'Designer et intégratrice', kinds: 'apercu,final' },
    { id: uid('ag_'), name: 'Milo (démo)', role: 'Rédacteur et retouches', kinds: 'final,modification' },
    { id: uid('ag_'), name: 'Nora (démo)', role: 'Contrôle et mise en ligne', kinds: 'livraison' },
  ];
  AGENTS.forEach((a, k) => add('INSERT INTO agents (id, name, role, kinds, token_hash, active, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
    a.id, a.name, a.role, a.kinds, `demo-${uid()}`, now - 120 * DAY, now - rnd(5, 90 + k * 600) * 60000));
  const [iris, milo, nora] = AGENTS.map((a) => a.id);
  const HOUR = 3600000;
  const CHANGES = [['Contact', 'Horaires', 'Fermé le lundi à partir de décembre.'], ['Services ou carte', 'Prix', 'Coupe homme : 36 € au lieu de 34 €.'], ['Accueil', 'Photo', 'Remplacer la grande photo par la nouvelle vitrine.'], ['Galerie', 'Photo', 'Ajouter les 3 photos de la fête du quartier.'], ['Accueil', 'Texte', 'Ajouter « Nouveau : brunch le samedi ».']];

  NAMES.forEach((n, i) => {
    const cid = uid('c_');
    const pid = uid('pr_');
    const plan = Math.random() < 0.4 ? 'quartz' : Math.random() < 0.75 ? 'opale' : 'diamant';
    const theme = pick(['lumen', 'nacre', 'chene']);
    const created = now - rnd(2, 420) * DAY;
    const age = (now - created) / DAY;
    const site = sitePrice(plan as any);
    // Tranquillité is part of every plan: monthly for most, yearly for some
    const subWanted = 1;
    const billing: Billing = Math.random() < 0.3 ? 'an' : 'mois';
    const monthly = subscriptionPrice(plan as any, 'mois');
    const period = subscriptionPrice(plan as any, billing);
    const status = age > 60 ? (Math.random() < 0.85 ? 'livre' : pick(['final_pret', 'final_valide', 'en_finalisation']))
      : age > 25 ? pick(['en_finalisation', 'final_pret', 'final_valide', 'mise_en_ligne', 'livre'])
      : age > 8 ? pick(['apercu_pret', 'apercu_valide', 'en_finalisation', 'demande'])
      : pick(['demande', 'demande', 'apercu_pret']);
    const name = `${pick(FIRST)} (démo)`;
    const email = `demo${i}@demo.opal.test`;
    add('INSERT INTO clients (id, email, name, company, phone, lang, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      cid, email, name, `${n} (démo)`, '', pick(['Français', 'Nederlands', 'English']), 1, created);
    const past = (s: string[]) => s.includes(status);
    const preview = !past(['demande']) ? `${siteUrl(env)}/apercu/${pid}` : null;
    const subStatus = status === 'livre' ? (Math.random() < 0.85 ? 'actif' : pick(['impaye', 'resilie', 'a_activer'])) : null;
    const delivered = Math.min(now - 2 * DAY, created + rnd(28, 45) * DAY);
    const subEnd = Math.min(now - DAY, delivered + rnd(90, 200) * DAY);
    add(`INSERT INTO projects (id, client_id, plan, theme, colors, pages, features, languages, objective, deadline, domain, sector, current_site, inspiration,
         status, preview_url, final_url, live_url, site_price, monthly_price, billing, discount, corrections_used, preview_changes, created_at, updated_at, sub_status, sub_started_at, sub_wanted, delivered_at, sub_ended_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      pid, cid, plan, theme, pick(['beige et doré', 'noir et blanc', 'vert sauge', '']), JSON.stringify(['Accueil', 'Services ou carte', 'À propos', 'Galerie', 'Contact']),
      JSON.stringify(Math.random() < 0.5 ? ['Prise de rendez-vous en ligne'] : []), JSON.stringify(['Français', 'Nederlands', 'English']),
      'Être trouvé par les clients du quartier et recevoir des demandes en ligne.', 'Dans le mois', '', pick(SECTORS), '', '',
      status, preview, past(['final_pret', 'final_valide', 'mise_en_ligne', 'livre']) ? preview : null, status === 'livre' ? `https://${n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}.example` : null,
      site, monthly, billing, 0, 0, 0, created, Math.min(now, created + age * 0.7 * DAY), subStatus, status === 'livre' ? delivered : null, subWanted,
      status === 'livre' ? delivered : null, subStatus === 'resilie' ? subEnd : null);

    if (past(['en_finalisation', 'final_pret', 'final_valide', 'mise_en_ligne', 'livre'])) paid(pid, 'acompte', deposit(site), created + rnd(3, 8) * DAY);
    if (past(['mise_en_ligne', 'livre'])) paid(pid, 'solde', balance(site), Math.min(now - DAY, created + rnd(22, 30) * DAY));
    if (status === 'apercu_valide') waiting(pid, 'acompte', deposit(site), now - rnd(1, 9) * DAY);
    if (status === 'final_valide') waiting(pid, 'solde', balance(site), now - rnd(1, 9) * DAY);
    if (status === 'livre' && subWanted && subStatus !== 'a_activer') {
      const end = subStatus === 'resilie' ? subEnd : now;
      for (let t = delivered; t < end; t += (billing === 'an' ? 365 : 30) * DAY) paid(pid, 'abonnement', period, t);
    }
    if (status === 'livre' && subStatus === 'a_activer') waiting(pid, 'abonnement', period, now - 2 * DAY);
    // modification tickets of the Tranquillité subscribers: some open, some done within 24 h
    if (subStatus === 'actif') for (let k = 0; k < Math.floor(rnd(0, 3)); k++) {
      const [pg, ty, ch] = pick(CHANGES);
      const at = now - rnd(0.1, 12) * DAY;
      const open = Math.random() < 0.35;
      const doneAt = at + rnd(2, 20) * HOUR;
      task(pid, 'modification', open ? 'agents' : 'done', open ? 'a_faire' : 'valide', `${ty} — ${pg}`, at, undefined, { Page: pg, Type: ty, Changement: ch },
        open ? at : doneAt, open && Math.random() < 0.5 ? null : milo, null);
      if (!open) task(pid, 'modification', 'done', 'fait', `${ty} — ${pg}`, at, undefined, {}, doneAt - HOUR, milo, at + rnd(0.2, 2) * HOUR);
    }
    if (status === 'demande') {
      // a new request waits for the founder's OK; once accepted, the preview waits at the agents
      if (Math.random() < 0.5) task(pid, 'demande', 'validation', 'en_attente', `Nouvelle demande — ${n} (démo)`, now - rnd(2, 40) * 3600000);
      else task(pid, 'apercu', 'agents', 'a_faire', `Aperçu gratuit — ${n} (démo)`, now - rnd(2, 40) * 3600000, undefined, {}, undefined, Math.random() < 0.5 ? iris : null);
    }
    if (status === 'en_finalisation') {
      const at = now - rnd(1, 6) * DAY;
      const started = Math.random() < 0.5;
      task(pid, 'final', 'agents', started ? 'en_cours' : 'a_faire', `Finaliser le site — ${n} (démo)`, at, undefined, {}, at,
        Math.random() < 0.7 ? pick([iris, milo]) : null, started ? at + rnd(1, 20) * HOUR : null);
    }
    // the agents' finished work on the delivered sites: handed in (fait), then validated by the founder (valide)
    if (status === 'livre') {
      const who = pick([iris, milo]);
      const start = delivered - rnd(10, 16) * DAY;
      const handed = start + rnd(6, 60) * HOUR;
      task(pid, 'final', 'done', 'fait', `Finaliser le site — ${n} (démo)`, start - HOUR, undefined, {}, handed, who, start);
      task(pid, 'final', 'done', 'valide', 'Site final prêt à montrer au client', handed, preview || undefined, {}, handed + rnd(1, 20) * HOUR, who, null);
      const live = delivered - rnd(0.2, 1) * DAY;
      task(pid, 'livraison', 'done', 'fait', `Mettre en ligne — ${n} (démo)`, live - 3 * HOUR, undefined, {}, live, nora, live - rnd(1, 3) * HOUR);
      task(pid, 'livraison', 'done', 'valide', 'Site prêt : confirmer la mise en ligne', live, undefined, {}, delivered, nora, null);
    }
    if (status === 'mise_en_ligne' || status === 'final_pret') add('UPDATE projects SET agent_id = ? WHERE id = ?', status === 'mise_en_ligne' ? nora : iris, pid);
    if (status === 'mise_en_ligne') task(pid, 'livraison', 'validation', 'en_attente', 'Site prêt : confirmer la mise en ligne', now - rnd(2, 20) * 3600000, preview || undefined, {}, undefined, nora);
    add('INSERT INTO events (id, project_id, actor, message, created_at) VALUES (?, ?, ?, ?, ?)', uid('e_'), pid, 'client', 'Compte confirmé, demande envoyée', created);
    if (Math.random() < 0.25) add('INSERT INTO messages (id, project_id, client_id, category, tier, name, email, subject, body, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      uid('msg_'), pid, cid, 'demande', plan, name, email, `Modification : Horaire — Contact`, 'Page : Contact · Changement : fermé le lundi', pick(['nouveau', 'traite']), now - rnd(1, 20) * DAY);
  });
  QUESTIONS.forEach((q, i) => add('INSERT INTO messages (id, category, tier, name, email, subject, body, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    uid('msg_'), 'question', 'prospect', `${pick(FIRST)} (démo)`, `question${i}@demo.opal.test`, `Question — ${q}`, q, i < 2 ? 'nouveau' : 'traite', now - rnd(1, 15) * DAY));
  COMPLAINTS.forEach((c, i) => add('INSERT INTO messages (id, category, tier, name, email, subject, body, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    uid('msg_'), 'plainte', pick(['opale', 'diamant', 'quartz']), `${pick(FIRST)} (démo)`, `plainte${i}@demo.opal.test`, 'Problème signalé (démo)', c, i === 0 ? 'nouveau' : 'traite', now - rnd(1, 30) * DAY));

  for (let i = 0; i < st.length; i += 80) await env.DB.batch(st.slice(i, i + 80));
  return redirect(withMsg(back, 'ok', `${NAMES.length} clients de démonstration ajoutés, avec ${AGENTS.length} agents.`), 303);
};
