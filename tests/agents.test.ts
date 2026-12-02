import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  AGENT_KINDS, LEGACY_AGENT, parseKinds, kindsCsv, hashToken, generateToken, safeEqual, matchToken,
  taskVisibleTo, jobFilter, projectProgress, workload, cleanAgentInput, toPublic, identityOf,
  createAgent, updateAgent, regenerateToken, setAgentActive, findAgentByToken, listAgents, assignTask, assignProject, getAgent,
  type AgentIdentity, type AgentRow, type WorkloadTask,
} from '../src/lib/agents.ts';
import { authenticateAgent, agentAuthorized } from '../src/lib/agentAuth.ts';
import { ensureSchema } from '../src/lib/db.ts';

// ---------- pure helpers ----------

test('kinds: known values only, canonical order, no duplicates', () => {
  assert.deepEqual(parseKinds('final, apercu,apercu,video, LIVRAISON'), ['apercu', 'final', 'livraison']);
  assert.deepEqual(parseKinds(['modification', 'x', 'apercu']), ['apercu', 'modification']);
  assert.deepEqual(parseKinds(null), []);
  assert.equal(kindsCsv(['livraison', 'apercu']), 'apercu,livraison');
  assert.deepEqual([...AGENT_KINDS], ['apercu', 'final', 'livraison', 'modification']);
});

test('tokens: SHA-256 hex, random, prefixed', async () => {
  // reference vector (FIPS 180-2)
  assert.equal(await hashToken('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const a = generateToken();
  const b = generateToken();
  assert.match(a, /^oag_[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
  assert.equal((await hashToken(a)).length, 64);
});

test('constant-time comparison and matching', async () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual('', ''), true);
  const h1 = await hashToken('one');
  const h2 = await hashToken('two');
  const rows = [
    { id: 'a', token_hash: h1, active: 0 },
    { id: 'b', token_hash: h2, active: 1 },
  ];
  assert.equal(matchToken(h2, rows)?.id, 'b');
  // a deactivated agent never matches
  assert.equal(matchToken(h1, rows), null);
  assert.equal(matchToken(await hashToken('three'), rows), null);
});

const designer: AgentIdentity = { agentId: 'ag_1', name: 'Iris', role: 'Designer', kinds: ['apercu', 'final'], legacy: false };
const lonely: AgentIdentity = { agentId: 'ag_3', name: 'Solo', role: '', kinds: [], legacy: false };
const jobs = [
  { id: 't1', kind: 'apercu', agent_id: null },
  { id: 't2', kind: 'apercu', agent_id: 'ag_1' },
  { id: 't3', kind: 'apercu', agent_id: 'ag_2' },
  { id: 't4', kind: 'livraison', agent_id: null },
  { id: 't5', kind: 'livraison', agent_id: 'ag_1' },
  { id: 't6', kind: 'final', agent_id: '' },
  { id: 't7', kind: 'modification', agent_id: 'ag_3' },
];

test('job visibility: own jobs, or free jobs of its kinds; the shared token sees all', () => {
  const seen = (a: AgentIdentity) => jobs.filter((t) => taskVisibleTo(t, a)).map((t) => t.id);
  assert.deepEqual(seen(designer), ['t1', 't2', 't5', 't6']);
  assert.deepEqual(seen(lonely), ['t7']);
  assert.deepEqual(seen(LEGACY_AGENT), jobs.map((t) => t.id));
});

test('job filter SQL matches the visibility rule (run on SQLite)', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE tasks (id TEXT, kind TEXT, stage TEXT, agent_id TEXT)');
  const ins = db.prepare("INSERT INTO tasks VALUES (?, ?, 'agents', ?)");
  for (const t of jobs) ins.run(t.id, t.kind, t.agent_id);
  for (const a of [designer, lonely, LEGACY_AGENT]) {
    const f = jobFilter(a);
    const rows = db.prepare(`SELECT id FROM tasks WHERE tasks.stage = 'agents'${f.sql} ORDER BY id`).all(...f.args) as { id: string }[];
    assert.deepEqual(rows.map((r) => r.id), jobs.filter((t) => taskVisibleTo(t, a)).map((t) => t.id), a.name);
  }
  assert.deepEqual(jobFilter(LEGACY_AGENT), { sql: '', args: [] });
  assert.deepEqual(jobFilter(lonely), { sql: ' AND tasks.agent_id = ?', args: ['ag_3'] });
});

test('project progress goes from draft (0) to online (1)', () => {
  assert.equal(projectProgress('brouillon'), 0);
  assert.equal(projectProgress('en_finalisation'), 0.5);
  assert.equal(projectProgress('livre'), 1);
  assert.equal(projectProgress('inconnu'), 0);
  assert.ok(projectProgress('apercu_valide') < projectProgress('final_pret'));
});

test('agent form input is cleaned and checked', () => {
  assert.deepEqual(cleanAgentInput({ name: '  Iris   Lumière ', role: ' Designer ', kinds: ['final', 'apercu'] }),
    { ok: true, name: 'Iris Lumière', role: 'Designer', kinds: ['apercu', 'final'] });
  assert.equal(cleanAgentInput({ name: 'Iris', kinds: 'apercu,final' }).ok, true);
  assert.equal(cleanAgentInput({ name: ' ', kinds: ['apercu'] }).ok, false);
  assert.equal(cleanAgentInput({ name: 'Iris', kinds: [] }).ok, false);
});

test('public view and identity never carry the token hash', () => {
  const row: AgentRow = { id: 'ag_1', name: 'Iris', role: null, kinds: 'final,apercu', token_hash: 'x'.repeat(64), active: 1, created_at: 1, last_seen_at: null };
  const pub = toPublic(row);
  assert.equal('token_hash' in pub, false);
  assert.deepEqual(pub.kinds, ['apercu', 'final']);
  assert.equal(pub.active, true);
  assert.deepEqual(identityOf(row), { agentId: 'ag_1', name: 'Iris', role: '', kinds: ['apercu', 'final'], legacy: false });
});

test('workload: open, waiting, done this month, average time, dossiers', () => {
  const NOW = Date.UTC(2026, 10, 15, 11);
  const H = 3_600_000;
  const agents: AgentRow[] = [
    { id: 'ag_1', name: 'Iris', role: 'Designer', kinds: 'apercu', token_hash: 'h1', active: 1, created_at: 0, last_seen_at: NOW - H },
    { id: 'ag_2', name: 'Noé', role: '', kinds: 'final', token_hash: 'h2', active: 1, created_at: 0, last_seen_at: null },
  ];
  const t = (o: Partial<WorkloadTask>): WorkloadTask => ({ agent_id: 'ag_1', project_id: 'p1', kind: 'apercu', stage: 'agents', status: 'a_faire', created_at: NOW - 10 * H, updated_at: NOW - H, started_at: null, ...o });
  const tasks: WorkloadTask[] = [
    t({}),
    t({ status: 'en_cours', project_id: 'p2' }),
    t({ stage: 'validation', status: 'en_attente' }),
    t({ stage: 'done', status: 'valide', updated_at: Date.UTC(2026, 10, 2) }),
    t({ stage: 'done', status: 'valide', updated_at: Date.UTC(2026, 9, 30) }),
    t({ stage: 'done', status: 'fait', started_at: NOW - 5 * H, updated_at: NOW - 3 * H }),
    t({ stage: 'done', status: 'fait', started_at: null, created_at: NOW - 8 * H, updated_at: NOW - 2 * H }),
    // too old for the average
    t({ stage: 'done', status: 'fait', started_at: NOW - 200 * 24 * H, updated_at: NOW - 100 * 24 * H }),
    t({ agent_id: 'ag_2', kind: 'final' }),
  ];
  const projects = [
    { id: 'p1', status: 'en_finalisation', company: 'Boulangerie Ixelles' },
    { id: 'p2', status: 'demande', name: 'Mme Dupont' },
    { id: 'p3', status: 'livre', agent_id: 'ag_2', company: 'Atelier Chêne' },
  ];
  const [iris, noe] = workload(agents, tasks, projects, NOW);
  assert.equal(iris.todo, 1);
  assert.equal(iris.inProgress, 1);
  assert.equal(iris.waiting, 1);
  assert.equal(iris.doneThisMonth, 1);
  // (2 h + 6 h) / 2
  assert.equal(iris.avgMinutes, 240);
  assert.deepEqual(iris.dossiers.map((d) => d.label), ['Mme Dupont', 'Boulangerie Ixelles']);
  assert.equal(iris.progress, (0.1 + 0.5) / 2);
  assert.equal('token_hash' in iris, false);
  assert.equal(noe.todo, 1);
  assert.equal(noe.avgMinutes, null);
  assert.deepEqual(noe.dossiers.map((d) => d.projectId).sort(), ['p1', 'p3']);
});

// ---------- database (D1 shim over node:sqlite) ----------

function d1() {
  const db = new DatabaseSync(':memory:');
  const statement = (sql: string) => {
    let args: unknown[] = [];
    const s = {
      bind(...a: unknown[]) { args = a.map((v) => (v === undefined ? null : v)); return s; },
      async first() { return (db.prepare(sql).get(...(args as any[])) as any) ?? null; },
      async all() { return { results: db.prepare(sql).all(...(args as any[])) }; },
      async run() { const r = db.prepare(sql).run(...(args as any[])); return { meta: { changes: Number(r.changes) } }; },
    };
    return s;
  };
  return { raw: db, prepare: statement, async batch(list: { run(): Promise<unknown> }[]) { for (const s of list) await s.run(); } };
}

const DB = d1();
const env = { DB, FILES: null, AGENT_TOKEN: 'shared-token-of-the-deployment-0123' } as any;
const rq = (token?: string) => new Request('https://studio.test/api/agent/jobs', { headers: token ? { authorization: `Bearer ${token}` } : {} });

test('schema: agents table and migrated columns exist', async () => {
  await ensureSchema(env);
  const cols = (t: string) => (DB.raw.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);
  assert.deepEqual(cols('agents'), ['id', 'name', 'role', 'kinds', 'token_hash', 'active', 'created_at', 'last_seen_at']);
  for (const c of ['layout', 'accent2', 'logo_file_id', 'delivered_at', 'sub_cancel_at', 'sub_ended_at', 'agent_id']) assert.ok(cols('projects').includes(c), c);
  for (const c of ['agent_id', 'started_at']) assert.ok(cols('tasks').includes(c), c);
  const indexes = (DB.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as { name: string }[]).map((i) => i.name);
  for (const i of ['idx_agents_token', 'idx_tasks_agent', 'idx_projects_agent']) assert.ok(indexes.includes(i), i);
});

let iris: { id: string; token: string };
let noe: { id: string; token: string };

test('create: the clear token is returned once, only its hash is stored', async () => {
  const a = await createAgent(env, { name: 'Iris', role: 'Designer', kinds: ['apercu', 'final'] });
  assert.equal(a.agent.name, 'Iris');
  assert.deepEqual(a.agent.kinds, ['apercu', 'final']);
  assert.equal('token_hash' in a.agent, false);
  const row = DB.raw.prepare('SELECT * FROM agents WHERE id = ?').get(a.agent.id) as any;
  assert.equal(row.token_hash, await hashToken(a.token));
  assert.ok(!JSON.stringify(row).includes(a.token));
  iris = { id: a.agent.id, token: a.token };
  const b = await createAgent(env, { name: 'Noé', role: 'Livreur', kinds: 'livraison' });
  noe = { id: b.agent.id, token: b.token };
  await assert.rejects(createAgent(env, { name: '', kinds: ['apercu'] }), /nom/);
});

test('authentication: own token, shared token, refusals', async () => {
  assert.equal((await findAgentByToken(env, iris.token))?.id, iris.id);
  assert.equal(await findAgentByToken(env, 'oag_wrong-token-of-the-right-length-000000000'), null);
  assert.equal(await findAgentByToken(env, 'short'), null);
  const me = await authenticateAgent(env, rq(iris.token));
  assert.deepEqual(me, { agentId: iris.id, name: 'Iris', role: 'Designer', kinds: ['apercu', 'final'], legacy: false });
  assert.ok((DB.raw.prepare('SELECT last_seen_at FROM agents WHERE id = ?').get(iris.id) as any).last_seen_at > 0);
  const legacy = await authenticateAgent(env, rq(env.AGENT_TOKEN));
  assert.equal(legacy?.agentId, null);
  assert.equal(legacy?.legacy, true);
  assert.equal(await authenticateAgent(env, rq()), null);
  assert.equal(await authenticateAgent(env, rq('nope')), null);
  assert.equal(agentAuthorized(env, rq(env.AGENT_TOKEN)), true);
  assert.equal(agentAuthorized(env, rq(iris.token)), false);
  // a shared token that is too short is never accepted
  assert.equal(await authenticateAgent({ ...env, AGENT_TOKEN: 'short' }, rq('short')), null);
});

test('regenerate: the old token stops working at once', async () => {
  const fresh = await regenerateToken(env, iris.id);
  assert.notEqual(fresh, iris.token);
  assert.equal(await findAgentByToken(env, iris.token), null);
  assert.equal((await findAgentByToken(env, fresh))?.id, iris.id);
  iris.token = fresh;
  await assert.rejects(regenerateToken(env, 'ag_missing'), /introuvable/);
});

test('update: name, role and kinds change, the token stays', async () => {
  await updateAgent(env, iris.id, { name: 'Iris', role: 'Designer et rédactrice', kinds: ['apercu', 'final', 'modification'] });
  assert.deepEqual((await getAgent(env, iris.id))?.kinds, ['apercu', 'final', 'modification']);
  assert.equal((await findAgentByToken(env, iris.token))?.id, iris.id);
});

test('assign and unassign a job, give a whole dossier', async () => {
  const now = Date.now();
  DB.raw.exec(`INSERT INTO clients (id, email, name, company) VALUES ('c1', 'a@b.be', 'Anne', 'Boulangerie Ixelles')`);
  DB.raw.prepare(`INSERT INTO projects (id, client_id, plan, status, created_at, updated_at) VALUES ('p1', 'c1', 'opale', 'en_finalisation', ?, ?)`).run(now, now);
  const task = DB.raw.prepare(`INSERT INTO tasks (id, project_id, kind, stage, status, title, created_at, updated_at) VALUES (?, 'p1', ?, 'agents', ?, ?, ?, ?)`);
  task.run('t1', 'final', 'a_faire', 'Finaliser le site', now, now);
  task.run('t2', 'livraison', 'a_faire', 'Mettre en ligne', now, now);
  task.run('t3', 'apercu', 'en_cours', 'Aperçu', now, now);

  await assignTask(env, 't1', iris.id);
  const t1 = () => DB.raw.prepare('SELECT agent_id, status FROM tasks WHERE id = ?').get('t1') as any;
  assert.equal(t1().agent_id, iris.id);
  assert.match((DB.raw.prepare("SELECT message FROM events ORDER BY created_at DESC LIMIT 1").get() as any).message, /Iris/);
  await assignTask(env, 't1', null);
  assert.equal(t1().agent_id, null);
  assert.equal(t1().status, 'a_faire');
  await assert.rejects(assignTask(env, 't1', 'ag_missing'), /introuvable/);

  // the dossier: free jobs that nobody started move to the agent; the one in progress stays as it is
  await assignProject(env, 'p1', noe.id);
  const owners = DB.raw.prepare('SELECT id, agent_id FROM tasks ORDER BY id').all() as any[];
  assert.deepEqual(owners.map((r) => r.agent_id), [noe.id, noe.id, null]);
  assert.equal((DB.raw.prepare('SELECT agent_id FROM projects WHERE id = ?').get('p1') as any).agent_id, noe.id);

  const stats = await listAgents(env);
  const n = stats.find((s) => s.id === noe.id)!;
  assert.equal(n.todo, 2);
  assert.deepEqual(n.dossiers.map((d) => d.label), ['Boulangerie Ixelles']);
  assert.equal(n.progress, 0.5);
});

test('deactivate: token refused, open jobs back in the shared queue', async () => {
  const freed = await setAgentActive(env, noe.id, false);
  assert.equal(freed, 2);
  assert.equal(await findAgentByToken(env, noe.token), null);
  assert.equal(await authenticateAgent(env, rq(noe.token)), null);
  const open = DB.raw.prepare("SELECT agent_id, status FROM tasks WHERE id IN ('t1', 't2')").all() as any[];
  assert.ok(open.every((r) => r.agent_id === null && r.status === 'a_faire'));
  assert.equal((DB.raw.prepare('SELECT agent_id FROM projects WHERE id = ?').get('p1') as any).agent_id, null);
  await assert.rejects(assignTask(env, 't1', noe.id), /désactivé/);
  // deactivated agents are listed last
  const list = await listAgents(env);
  assert.equal(list[list.length - 1].id, noe.id);
  assert.equal(list[list.length - 1].active, false);
  // and can come back with the same token
  await setAgentActive(env, noe.id, true);
  assert.equal((await findAgentByToken(env, noe.token))?.id, noe.id);
});
