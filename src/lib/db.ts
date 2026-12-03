// Database (Cloudflare D1 = SQLite). Tables are created automatically on first use.
import type { Env } from './env';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, company TEXT, phone TEXT,
    lang TEXT DEFAULT 'Français', verified INTEGER DEFAULT 0, created_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS codes (
    email TEXT NOT NULL, role TEXT NOT NULL, code_hash TEXT NOT NULL, expires_at INTEGER, attempts INTEGER DEFAULT 0,
    created_at INTEGER, PRIMARY KEY (email, role))`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, role TEXT NOT NULL, client_id TEXT, email TEXT, expires_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY, client_id TEXT NOT NULL, plan TEXT, theme TEXT, colors TEXT, pages TEXT, features TEXT,
    languages TEXT, objective TEXT, deadline TEXT, domain TEXT, sector TEXT, current_site TEXT, inspiration TEXT,
    status TEXT, preview_url TEXT, final_url TEXT, live_url TEXT,
    site_price INTEGER, monthly_price INTEGER, discount INTEGER DEFAULT 0,
    corrections_used INTEGER DEFAULT 0, preview_changes INTEGER DEFAULT 0, created_at INTEGER, updated_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY, project_id TEXT, kind TEXT, stage TEXT, lane TEXT DEFAULT 'normal', status TEXT,
    title TEXT, summary TEXT, agent TEXT, payload TEXT, result_url TEXT, created_at INTEGER, updated_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY, project_id TEXT, kind TEXT, amount INTEGER, status TEXT, provider_ref TEXT,
    created_at INTEGER, paid_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY, project_id TEXT, key TEXT, name TEXT, size INTEGER, type TEXT, created_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS emails (
    id TEXT PRIMARY KEY, to_addr TEXT, subject TEXT, html TEXT, status TEXT, error TEXT, created_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY, project_id TEXT, actor TEXT, message TEXT, created_at INTEGER)`,
  // messages received: contact form, client requests, complaints, new accounts
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY, project_id TEXT, client_id TEXT, category TEXT, tier TEXT, name TEXT, email TEXT,
    subject TEXT, body TEXT, status TEXT DEFAULT 'nouveau', created_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  // named AI agents: each one has its own token (only its SHA-256 is stored), a role and the kinds of work it takes
  `CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT, kinds TEXT, token_hash TEXT NOT NULL,
    active INTEGER DEFAULT 1, created_at INTEGER, last_seen_at INTEGER)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_agents_token ON agents(token_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_stage ON tasks(stage, status)`,
  `CREATE INDEX IF NOT EXISTS idx_projects_client ON projects(client_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_paid ON payments(status, paid_at)`,
  `CREATE INDEX IF NOT EXISTS idx_messages_cat ON messages(category, status)`,
  // lookups by project, used on every admin and client page
  `CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_project ON payments(project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_files_project ON files(project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_events_project ON events(project_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_events_time ON events(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at)`,
];

// columns added after the first version (ALTER TABLE fails harmlessly when the column exists)
const MIGRATIONS = [
  'ALTER TABLE payments ADD COLUMN receipt_no TEXT',
  'ALTER TABLE payments ADD COLUMN reminded_at INTEGER',
  'ALTER TABLE projects ADD COLUMN sub_status TEXT',
  'ALTER TABLE projects ADD COLUMN sub_started_at INTEGER',
  'ALTER TABLE projects ADD COLUMN stripe_customer TEXT',
  'ALTER TABLE projects ADD COLUMN stripe_sub TEXT',
  // offer v4: the Tranquillité subscription is an option ticked at order time (or activated later)
  'ALTER TABLE projects ADD COLUMN sub_wanted INTEGER DEFAULT 0',
  // the client's access to their delivered site (admin url, login), written by the studio
  'ALTER TABLE projects ADD COLUMN access_notes TEXT',
  // Deluxe configurator: structure {hero, shape, mood} as JSON, second colour, uploaded logo (files.id)
  'ALTER TABLE projects ADD COLUMN layout TEXT',
  'ALTER TABLE projects ADD COLUMN accent2 TEXT',
  'ALTER TABLE projects ADD COLUMN logo_file_id TEXT',
  // dates for the finance charts and the Tranquillité cancellation
  'ALTER TABLE projects ADD COLUMN delivered_at INTEGER',
  'ALTER TABLE projects ADD COLUMN sub_cancel_at INTEGER',
  'ALTER TABLE projects ADD COLUMN sub_ended_at INTEGER',
  // agents: the dossier's agent (new jobs of the project go to them), the agent of each task, when work started
  'ALTER TABLE projects ADD COLUMN agent_id TEXT',
  'ALTER TABLE tasks ADD COLUMN agent_id TEXT',
  'ALTER TABLE tasks ADD COLUMN started_at INTEGER',
  // indexes on migrated columns live here: in SCHEMA they would run before the columns exist
  'CREATE INDEX IF NOT EXISTS idx_tasks_agent ON tasks(agent_id, stage)',
  'CREATE INDEX IF NOT EXISTS idx_projects_agent ON projects(agent_id)',
  // subscriptions per plan: paid by month or by year
  "ALTER TABLE projects ADD COLUMN billing TEXT DEFAULT 'mois'",
  // the content of each client site (clients/<slug>/site.json), edited by the studio and the client
  'CREATE TABLE IF NOT EXISTS site_content (project_id TEXT PRIMARY KEY, slug TEXT NOT NULL, json TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER, updated_by TEXT)',
  // publications of the client sites (GitHub workflow), and the client's content edits waiting, validated, published
  'CREATE TABLE IF NOT EXISTS publications (id TEXT PRIMARY KEY, project_id TEXT, version INTEGER, mode TEXT, status TEXT, run_url TEXT, error TEXT, created_at INTEGER, finished_at INTEGER)',
  'CREATE INDEX IF NOT EXISTS idx_publications_project ON publications(project_id, created_at)',
  'CREATE TABLE IF NOT EXISTS content_changes (id TEXT PRIMARY KEY, project_id TEXT, base_version INTEGER, changes TEXT, fast INTEGER, status TEXT, reason TEXT, validated_by TEXT, publication_id TEXT, created_at INTEGER, decided_at INTEGER)',
  'CREATE INDEX IF NOT EXISTS idx_changes_project ON content_changes(project_id, status)',
  // requests marked by the studio (nouvelle_page, hors_formule), the plan an upgrade payment buys, the first unpaid day
  'ALTER TABLE tasks ADD COLUMN scope TEXT',
  'ALTER TABLE payments ADD COLUMN plan_to TEXT',
  'ALTER TABLE projects ADD COLUMN sub_unpaid_at INTEGER',
];

let ready = false;
export async function ensureSchema(env: Env) {
  if (ready) return;
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  for (const m of MIGRATIONS) {
    try { await env.DB.prepare(m).run(); } catch { /* column already there */ }
  }
  ready = true;
}

export async function getSetting(env: Env, key: string, fallback = '') {
  const r = await one<any>(env, 'SELECT value FROM settings WHERE key = ?', key);
  return r?.value ?? fallback;
}
export const setSetting = (env: Env, key: string, value: string) =>
  run(env, 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);

export const now = () => Date.now();

export function uid(prefix = '') {
  const b = new Uint8Array(10);
  crypto.getRandomValues(b);
  return prefix + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function one<T = any>(env: Env, sql: string, ...args: any[]): Promise<T | null> {
  return (await env.DB.prepare(sql).bind(...args).first()) ?? null;
}

export async function all<T = any>(env: Env, sql: string, ...args: any[]): Promise<T[]> {
  const r = await env.DB.prepare(sql).bind(...args).all();
  return (r?.results ?? []) as T[];
}

export async function run(env: Env, sql: string, ...args: any[]) {
  return env.DB.prepare(sql).bind(...args).run();
}

export const parseList = (v: string | null | undefined): string[] => {
  try {
    const x = JSON.parse(v || '[]');
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
};

export const parseObj = (v: string | null | undefined): Record<string, any> => {
  try {
    return JSON.parse(v || '{}') || {};
  } catch {
    return {};
  }
};
