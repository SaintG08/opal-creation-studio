// Named AI agents. Each agent has a name, a role, the kinds of work it takes and its own token.
// The token is shown once at creation (or regeneration); only its SHA-256 is stored.
// The shared AGENT_TOKEN still works as the "historical" agent, which sees every job (src/lib/agentAuth.ts).
//
// The pure helpers at the top (hashing, comparison, job filter, workload) are tested in tests/agents.test.ts.
// Imports carry the .ts extension so `node --test` can load this file without Astro.
import type { Env } from './env';
import { one, all, run, uid, now } from './db.ts';
import { monthStart, STUDIO_TZ } from './finance.ts';

export const AGENT_KINDS = ['apercu', 'final', 'livraison', 'modification'] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];
export const KIND_LABEL: Record<AgentKind, string> = {
  apercu: 'Aperçu', final: 'Site final', livraison: 'Mise en ligne', modification: 'Modifications',
};

export interface AgentRow {
  id: string; name: string; role: string | null; kinds: string | null; token_hash: string;
  active: number; created_at: number | null; last_seen_at: number | null;
}
/** An agent as shown in the admin: never carries the token hash. */
export interface AgentPublic {
  id: string; name: string; role: string; kinds: AgentKind[]; active: boolean;
  created_at: number | null; last_seen_at: number | null;
}
/** Who is calling the agent API. agentId is null for the shared AGENT_TOKEN, whose kinds are null (every kind). */
export interface AgentIdentity {
  agentId: string | null; name: string; role: string; kinds: AgentKind[] | null; legacy: boolean;
}
export const LEGACY_AGENT: AgentIdentity = Object.freeze({
  agentId: null, name: 'Agent historique', role: 'Jeton partagé AGENT_TOKEN', kinds: null, legacy: true,
}) as AgentIdentity;

const TOKEN_PREFIX = 'oag_';
const NAME_MAX = 60;
const ROLE_MAX = 80;

// ---------- pure helpers ----------

/** Kinds from the stored CSV (or a list of form values): known kinds only, no duplicates, in the canonical order. */
export function parseKinds(v: string | readonly unknown[] | null | undefined): AgentKind[] {
  const list = Array.isArray(v) ? v.map(String) : String(v ?? '').split(',');
  const set = new Set(list.map((k) => k.trim().toLowerCase()));
  return AGENT_KINDS.filter((k) => set.has(k));
}
export const kindsCsv = (v: string | readonly unknown[] | null | undefined) => parseKinds(v).join(',');

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('');

/** SHA-256 of a token, in lowercase hex (64 characters). */
export async function hashToken(token: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
}

/** A new agent token: "oag_" + 32 random bytes in base64url (47 characters). */
export function generateToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  const b64 = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return TOKEN_PREFIX + b64;
}

/** String comparison whose duration does not depend on where the strings differ. */
export function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0);
  return diff === 0;
}

/** The active row whose hash matches, compared in constant time against every row (no early exit). */
export function matchToken<T extends { token_hash: string; active?: number | boolean | null }>(hash: string, rows: readonly T[]): T | null {
  let found: T | null = null;
  for (const r of rows) {
    const same = safeEqual(hash, String(r.token_hash || ''));
    if (same && r.active !== 0 && r.active !== false && !found) found = r;
  }
  return found;
}

export function toPublic(r: AgentRow): AgentPublic {
  return {
    id: r.id, name: r.name, role: r.role || '', kinds: parseKinds(r.kinds), active: !!r.active,
    created_at: r.created_at ?? null, last_seen_at: r.last_seen_at ?? null,
  };
}

export function identityOf(r: AgentRow): AgentIdentity {
  return { agentId: r.id, name: r.name, role: r.role || '', kinds: parseKinds(r.kinds), legacy: false };
}

const unassigned = (id: unknown) => id === null || id === undefined || id === '';

/**
 * Can this agent see (and take) this job? Its own jobs, or the unassigned jobs of its kinds.
 * The historical agent (shared token) sees every job, as before.
 */
export function taskVisibleTo(task: { agent_id?: string | null; kind: string }, agent: AgentIdentity): boolean {
  if (agent.legacy || agent.agentId === null) return true;
  if (task.agent_id === agent.agentId) return true;
  return unassigned(task.agent_id) && (agent.kinds || []).includes(task.kind as AgentKind);
}

/** The same rule as taskVisibleTo, as a SQL fragment to append to a WHERE on `tasks`. */
export function jobFilter(agent: AgentIdentity): { sql: string; args: string[] } {
  if (agent.legacy || agent.agentId === null) return { sql: '', args: [] };
  const kinds = agent.kinds || [];
  if (!kinds.length) return { sql: ' AND tasks.agent_id = ?', args: [agent.agentId] };
  return {
    sql: ` AND (tasks.agent_id = ? OR ((tasks.agent_id IS NULL OR tasks.agent_id = '') AND tasks.kind IN (${kinds.map(() => '?').join(', ')})))`,
    args: [agent.agentId, ...kinds],
  };
}

/** How far a project is in the studio's process, from 0 (draft) to 1 (online). */
const FLOW: Record<string, number> = {
  brouillon: 0, demande: 0.1, changement_apercu: 0.2, apercu_pret: 0.25, apercu_valide: 0.35, en_finalisation: 0.5,
  final_corrections: 0.65, final_pret: 0.7, final_valide: 0.8, mise_en_ligne: 0.9, livre: 1,
};
export const projectProgress = (status: string | null | undefined) => FLOW[String(status)] ?? 0;

export interface WorkloadTask {
  agent_id: string | null; project_id: string | null; kind: string; stage: string; status: string;
  created_at: number | null; updated_at: number | null; started_at?: number | null;
}
export interface WorkloadProject { id: string; status: string; agent_id?: string | null; company?: string | null; name?: string | null }
export interface AgentDossier { projectId: string; label: string; status: string; progress: number }
export interface AgentStats extends AgentPublic {
  /** jobs assigned and not started yet */
  todo: number;
  /** jobs started (status en_cours) */
  inProgress: number;
  /** work handed in, waiting for the founder's validation */
  waiting: number;
  /** work validated by the founder since the 1st of the current month */
  doneThisMonth: number;
  /** average time between taking a job and handing it in, over the last 90 days (minutes), null without data */
  avgMinutes: number | null;
  /** the projects the agent works on (its dossier, or an open job) */
  dossiers: AgentDossier[];
  /** mean progress of the dossiers, 0..1, null without dossier */
  progress: number | null;
}

const DAY = 86_400_000;

/** Workload of every agent, from its tasks and the projects it handles. Pure: the caller gives the rows and "now". */
export function workload(agents: readonly AgentRow[], tasks: readonly WorkloadTask[], projects: readonly WorkloadProject[], nowMs: number, timeZone = STUDIO_TZ): AgentStats[] {
  const since = monthStart(nowMs, timeZone);
  const avgSince = nowMs - 90 * DAY;
  const byId = new Map(projects.map((p) => [p.id, p]));
  return agents.map((a) => {
    const mine = tasks.filter((t) => t.agent_id === a.id);
    const open = mine.filter((t) => t.stage === 'agents');
    const durations = mine
      .filter((t) => t.stage === 'done' && t.status === 'fait' && (t.updated_at ?? 0) >= avgSince && t.updated_at)
      .map((t) => (t.updated_at as number) - (t.started_at ?? t.created_at ?? (t.updated_at as number)))
      .filter((d) => d >= 0);
    const projectIds = new Set<string>();
    for (const p of projects) if (p.agent_id === a.id) projectIds.add(p.id);
    for (const t of mine) if (t.project_id && (t.stage === 'agents' || t.stage === 'validation')) projectIds.add(t.project_id);
    const dossiers = [...projectIds].map((id) => byId.get(id)).filter((p): p is WorkloadProject => !!p)
      .map((p) => ({ projectId: p.id, label: p.company || p.name || p.id, status: p.status, progress: projectProgress(p.status) }))
      .sort((x, y) => x.progress - y.progress || x.label.localeCompare(y.label, 'fr'));
    return {
      ...toPublic(a),
      todo: open.filter((t) => t.status !== 'en_cours').length,
      inProgress: open.filter((t) => t.status === 'en_cours').length,
      waiting: mine.filter((t) => t.stage === 'validation').length,
      doneThisMonth: mine.filter((t) => t.stage === 'done' && t.status === 'valide' && (t.updated_at ?? 0) >= since).length,
      avgMinutes: durations.length ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length / 60_000) : null,
      dossiers,
      progress: dossiers.length ? dossiers.reduce((s, d) => s + d.progress, 0) / dossiers.length : null,
    };
  });
}

/** Checks the admin form for a new agent. Returns the clean values or the reason it is refused. */
export function cleanAgentInput(input: { name?: unknown; role?: unknown; kinds?: unknown }):
  { ok: true; name: string; role: string; kinds: AgentKind[] } | { ok: false; error: string } {
  const name = String(input.name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  const role = String(input.role ?? '').replace(/\s+/g, ' ').trim().slice(0, ROLE_MAX);
  const kinds = parseKinds(Array.isArray(input.kinds) ? input.kinds : String(input.kinds ?? ''));
  if (!name) return { ok: false, error: 'Donnez un nom à l\'agent.' };
  if (!kinds.length) return { ok: false, error: 'Choisissez au moins un type de tâche.' };
  return { ok: true, name, role, kinds };
}

// ---------- database ----------

export async function getAgent(env: Env, id: string): Promise<AgentPublic | null> {
  const r = await one<AgentRow>(env, 'SELECT * FROM agents WHERE id = ?', id);
  return r ? toPublic(r) : null;
}

/** Creates an agent. The clear token is returned here only: show it once, it cannot be read again. */
export async function createAgent(env: Env, input: { name?: unknown; role?: unknown; kinds?: unknown }):
  Promise<{ agent: AgentPublic; token: string }> {
  const c = cleanAgentInput(input);
  if ('error' in c) throw new Error(c.error);
  const token = generateToken();
  const id = uid('ag_');
  await run(env, 'INSERT INTO agents (id, name, role, kinds, token_hash, active, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, 1, ?, NULL)',
    id, c.name, c.role, c.kinds.join(','), await hashToken(token), now());
  return { agent: (await getAgent(env, id)) as AgentPublic, token };
}

/** Changes the agent's name, role or kinds (its token stays the same). */
export async function updateAgent(env: Env, id: string, input: { name?: unknown; role?: unknown; kinds?: unknown }) {
  const c = cleanAgentInput(input);
  if ('error' in c) throw new Error(c.error);
  const r = await run(env, 'UPDATE agents SET name = ?, role = ?, kinds = ? WHERE id = ?', c.name, c.role, c.kinds.join(','), id);
  if (!r?.meta?.changes) throw new Error('Agent introuvable.');
}

/** A new token for the agent: the old one stops working at once. Returns the clear token (shown once). */
export async function regenerateToken(env: Env, id: string): Promise<string> {
  const token = generateToken();
  const r = await run(env, 'UPDATE agents SET token_hash = ? WHERE id = ?', await hashToken(token), id);
  if (!r?.meta?.changes) throw new Error('Agent introuvable.');
  return token;
}

/**
 * Turns an agent off (its token is refused) or back on. Turning it off puts its open jobs back in the
 * shared queue, so no work stays stuck. Returns the number of jobs put back.
 */
export async function setAgentActive(env: Env, id: string, active: boolean): Promise<number> {
  const r = await run(env, 'UPDATE agents SET active = ? WHERE id = ?', active ? 1 : 0, id);
  if (!r?.meta?.changes) throw new Error('Agent introuvable.');
  if (active) return 0;
  const freed = await run(env, "UPDATE tasks SET agent_id = NULL, status = 'a_faire', started_at = NULL, updated_at = ? WHERE agent_id = ? AND stage = 'agents'", now(), id);
  await run(env, 'UPDATE projects SET agent_id = NULL WHERE agent_id = ?', id);
  return Number(freed?.meta?.changes || 0);
}
export const deactivateAgent = (env: Env, id: string) => setAgentActive(env, id, false);

/** Every agent with its workload (most active first, deactivated agents last). */
export async function listAgents(env: Env, nowMs = now()): Promise<AgentStats[]> {
  const agents = await all<AgentRow>(env, 'SELECT * FROM agents ORDER BY active DESC, name COLLATE NOCASE');
  if (!agents.length) return [];
  const tasks = await all<WorkloadTask>(env,
    `SELECT agent_id, project_id, kind, stage, status, created_at, updated_at, started_at FROM tasks
     WHERE agent_id IS NOT NULL AND agent_id <> '' AND (stage IN ('agents', 'validation') OR updated_at >= ?)`, nowMs - 100 * DAY);
  const projects = await all<WorkloadProject>(env,
    `SELECT projects.id, projects.status, projects.agent_id, clients.company, clients.name
     FROM projects LEFT JOIN clients ON clients.id = projects.client_id
     WHERE projects.agent_id IS NOT NULL
        OR projects.id IN (SELECT project_id FROM tasks WHERE agent_id IS NOT NULL AND stage IN ('agents', 'validation'))`);
  return workload(agents, tasks, projects, nowMs);
}

/** The active agent owning this clear token, or null. Every active hash is compared in constant time. */
export async function findAgentByToken(env: Env, token: string): Promise<AgentRow | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  const hash = await hashToken(token);
  const rows = await all<AgentRow>(env, 'SELECT * FROM agents WHERE active = 1');
  return matchToken(hash, rows);
}

/** Notes the agent's last call (at most one write per minute). */
export async function touchAgent(env: Env, id: string, nowMs = now()) {
  await run(env, 'UPDATE agents SET last_seen_at = ? WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < ?)', nowMs, id, nowMs - 60_000);
}

async function activeAgent(env: Env, id: string) {
  const a = await one<AgentRow>(env, 'SELECT * FROM agents WHERE id = ?', id);
  if (!a) throw new Error('Agent introuvable.');
  if (!a.active) throw new Error('Cet agent est désactivé.');
  return a;
}

const logEvent = (env: Env, projectId: string | null, message: string) =>
  run(env, 'INSERT INTO events (id, project_id, actor, message, created_at) VALUES (?, ?, ?, ?, ?)', uid('e_'), projectId, 'toi', message, now());

/**
 * Gives a job waiting at the agents to an agent (agentId) or puts it back in the shared queue (null).
 * A job taken away from an agent goes back to "à faire".
 */
export async function assignTask(env: Env, taskId: string, agentId: string | null) {
  const t = await one<any>(env, 'SELECT * FROM tasks WHERE id = ?', taskId);
  if (!t || t.stage !== 'agents') throw new Error('Cette tâche n\'est plus chez les agents.');
  if (agentId) {
    const a = await activeAgent(env, agentId);
    if (t.agent_id === a.id) return;
    await run(env, "UPDATE tasks SET agent_id = ?, status = 'a_faire', started_at = NULL, updated_at = ? WHERE id = ?", a.id, now(), t.id);
    await logEvent(env, t.project_id, `Tâche attribuée à ${a.name}\u00a0: ${t.title}`);
  } else {
    if (unassigned(t.agent_id)) return;
    await run(env, "UPDATE tasks SET agent_id = NULL, status = 'a_faire', started_at = NULL, updated_at = ? WHERE id = ?", now(), t.id);
    await logEvent(env, t.project_id, `Tâche remise dans la file commune\u00a0: ${t.title}`);
  }
}
export const unassignTask = (env: Env, taskId: string) => assignTask(env, taskId, null);

/**
 * Gives a whole dossier to an agent: its next jobs go to them, and the open jobs nobody has started yet move to them.
 * null removes the dossier's agent (jobs already assigned keep their agent).
 */
export async function assignProject(env: Env, projectId: string, agentId: string | null) {
  const p = await one<any>(env, 'SELECT id, agent_id FROM projects WHERE id = ?', projectId);
  if (!p) throw new Error('Projet introuvable.');
  if (!agentId) {
    if (unassigned(p.agent_id)) return;
    await run(env, 'UPDATE projects SET agent_id = NULL, updated_at = ? WHERE id = ?', now(), p.id);
    await logEvent(env, p.id, 'Dossier retiré de son agent');
    return;
  }
  const a = await activeAgent(env, agentId);
  await run(env, 'UPDATE projects SET agent_id = ?, updated_at = ? WHERE id = ?', a.id, now(), p.id);
  await run(env, "UPDATE tasks SET agent_id = ?, updated_at = ? WHERE project_id = ? AND stage = 'agents' AND status = 'a_faire'",
    a.id, now(), p.id);
  await logEvent(env, p.id, `Dossier attribué à ${a.name}`);
}
