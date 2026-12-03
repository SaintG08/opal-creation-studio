import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d1, r2 } from './support/fakes.ts';
import { ensureSchema, one, run } from '../src/lib/db.ts';
import { datedRebuildsDue, createPublication, finishPublication, dayKeyAfter, brusselsDay, queueDatedRebuilds } from '../src/lib/publish.ts';

test('the day after a date key', () => {
  assert.equal(dayKeyAfter('2026-12-31'), '2027-01-01');
  assert.equal(dayKeyAfter('2026-02-28'), '2026-03-01');
});

test('dated rebuilds: notice starting today, notice ended yesterday, availability of yesterday', () => {
  const today = '2026-12-10';
  const sites = [
    { projectId: 'starts', site: { notice: { text: 'x', from: '2026-12-10', to: '2026-12-20' } } },
    { projectId: 'ended', site: { notice: { text: 'x', from: '2026-12-01', to: '2026-12-09' } } },
    { projectId: 'avail', site: { availability: { items: [{ label: 'a', date: '2026-12-01' }, { label: 'b', date: '2026-12-09' }] } } },
    { projectId: 'quiet', site: { notice: { text: 'x', from: '2026-12-01', to: '2026-12-30' }, availability: { items: [{ date: '2026-12-15' }] } } },
    { projectId: 'none', site: {} },
  ];
  assert.deepEqual(datedRebuildsDue(sites, today), ['starts', 'ended', 'avail']);
});

const env = { DB: d1(), FILES: r2(), DEV_MODE: '1' } as any;

test('without GitHub secrets a publication stays local', async () => {
  await ensureSchema(env);
  await run(env, "INSERT INTO clients (id, email, name, created_at) VALUES ('c1', 'c1@test.example', 'Cli', 1)");
  await run(env, "INSERT INTO projects (id, client_id, plan, status, created_at, updated_at) VALUES ('pr_x', 'c1', 'opale', 'livre', 1, 1)");
  const p = await createPublication(env, 'pr_x', 'publish');
  assert.equal(p.status, 'local');
  const row = await one<any>(env, 'SELECT * FROM publications WHERE id = ?', p.id);
  assert.equal(row.mode, 'publish');
  assert.equal(row.project_id, 'pr_x');
});

test('with GitHub secrets the workflow is dispatched', async () => {
  const sent: any[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: any) => { sent.push([url, JSON.parse(init.body)]); return new Response(null, { status: 204 }); }) as any;
  try {
    const p = await createPublication({ ...env, GITHUB_DISPATCH_TOKEN: 'ghp_x', GITHUB_REPO: 'studio/sites' }, 'pr_x', 'offline');
    assert.equal(p.status, 'a_publier');
    assert.equal(sent[0][0], 'https://api.github.com/repos/studio/sites/dispatches');
    assert.deepEqual(sent[0][1], { event_type: 'publish-site', client_payload: { publication: p.id } });
  } finally { globalThis.fetch = real; }
});

test('a publication online marks its changes published', async () => {
  const p = await createPublication(env, 'pr_x', 'publish');
  await run(env, "INSERT INTO content_changes (id, project_id, base_version, changes, fast, status, publication_id, created_at) VALUES ('ch1', 'pr_x', 1, '[]', 0, 'validee', ?, 1)", p.id);
  await finishPublication(env, p.id, { status: 'en_ligne', run_url: 'https://github.com/run/1' });
  assert.equal((await one<any>(env, 'SELECT status FROM content_changes WHERE id = ?', 'ch1')).status, 'publiee');
  const row = await one<any>(env, 'SELECT status, run_url, finished_at FROM publications WHERE id = ?', p.id);
  assert.equal(row.status, 'en_ligne');
  assert.equal(row.run_url, 'https://github.com/run/1');
  assert.ok(row.finished_at > 0);
});

test('a failed publication keeps its changes and records the error', async () => {
  const p = await createPublication(env, 'pr_x', 'publish');
  await run(env, "INSERT INTO content_changes (id, project_id, base_version, changes, fast, status, publication_id, created_at) VALUES ('ch2', 'pr_x', 1, '[]', 0, 'validee', ?, 1)", p.id);
  await finishPublication(env, p.id, { status: 'echec', error: 'build cassé' });
  assert.equal((await one<any>(env, 'SELECT status FROM content_changes WHERE id = ?', 'ch2')).status, 'validee');
  assert.equal((await one<any>(env, 'SELECT error FROM publications WHERE id = ?', p.id)).error, 'build cassé');
});

test('daily rebuild: one publication per due site with an active subscription, never twice the same day', async () => {
  const today = brusselsDay();
  const notice = JSON.stringify({ notice: { text: 'Fermé', from: today, to: today } });
  await run(env, "INSERT INTO clients (id, email, name, created_at) VALUES ('c2', 'c2@test.example', 'Cli2', 1)");
  await run(env, "INSERT INTO projects (id, client_id, plan, status, sub_status, created_at, updated_at) VALUES ('pr_on', 'c2', 'opale', 'livre', 'actif', 1, 1)");
  await run(env, "INSERT INTO projects (id, client_id, plan, status, sub_status, created_at, updated_at) VALUES ('pr_off', 'c2', 'opale', 'livre', 'resilie', 1, 1)");
  for (const id of ['pr_on', 'pr_off']) await run(env, 'INSERT INTO site_content (project_id, slug, json, version, updated_at, updated_by) VALUES (?, ?, ?, 1, 1, ?)', id, id.replace('_', '-'), notice, 'studio');
  const first = await queueDatedRebuilds(env, today);
  assert.equal(first.length, 1);
  assert.equal((await one<any>(env, 'SELECT project_id FROM publications WHERE id = ?', first[0])).project_id, 'pr_on');
  assert.deepEqual(await queueDatedRebuilds(env, today), []);
});
