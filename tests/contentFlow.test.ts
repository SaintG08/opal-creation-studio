import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d1, r2 } from './support/fakes.ts';
import { ensureSchema, one, all, run } from '../src/lib/db.ts';
import { saveContent, getContent } from '../src/lib/siteContent.ts';
import { readSection } from '../src/lib/edits.ts';
import { mergePending, isStale, submitChanges, approveChange, refuseChange, revertChange, editableContent } from '../src/lib/contentFlow.ts';

test('mergePending: same path keeps the first before and the last after, other paths are added', () => {
  const merged = mergePending(
    [{ path: 'hero.title.fr', before: 'A', after: 'B' }, { path: 'brand.phone', before: '1', after: '2' }],
    [{ path: 'hero.title.fr', before: 'B', after: 'C' }, { path: 'hero.text.fr', before: 'x', after: 'y' }],
  );
  assert.deepEqual(merged, [
    { path: 'hero.title.fr', before: 'A', after: 'C' },
    { path: 'brand.phone', before: '1', after: '2' },
    { path: 'hero.text.fr', before: 'x', after: 'y' },
  ]);
});

test('mergePending drops a change brought back to where it started', () => {
  assert.deepEqual(mergePending([{ path: 'brand.phone', before: '1', after: '2' }], [{ path: 'brand.phone', before: '2', after: '1' }]), []);
});

test('isStale', () => {
  assert.equal(isStale(3, 3), false);
  assert.equal(isStale(2, 3), true);
});

const env = { DB: d1(), FILES: r2(), DEV_MODE: '1' } as any;
const project = { id: 'pr_f', plan: 'opale', sub_status: 'actif' };
const SITE = {
  plan: 'opale', languages: ['fr', 'nl'],
  brand: { name: 'Atelier', phone: '+32 2 123 45 67' },
  hero: { title: { fr: 'Bonjour', nl: 'Hallo' }, text: { fr: 'Texte', nl: 'Tekst' } },
  hours: { mon: '09:00-18:00' },
};

test('the whole flow: fast change online at once, slow change waits, validated, refused, reverted', async () => {
  await ensureSchema(env);
  await run(env, "INSERT INTO clients (id, email, name, created_at) VALUES ('c_f', 'client@test.example', 'Cli', 1)");
  await run(env, "INSERT INTO projects (id, client_id, plan, status, sub_status, created_at, updated_at) VALUES ('pr_f', 'c_f', 'opale', 'livre', 'actif', 1, 1)");
  await saveContent(env, 'pr_f', { slug: 'atelier', site: SITE, expected: null, by: 'studio' });

  // fast: hours go online at once
  const hours: any = readSection(SITE, 'hours', 'fr');
  hours.mon = '10:00-18:00';
  const fast: any = await submitChanges(env, project, 'hours', hours, 'fr', 1);
  assert.deepEqual(fast, { ok: true, published: true, pending: false });
  const afterFast = (await getContent(env, 'pr_f'))!;
  assert.equal(afterFast.version, 2);
  assert.equal(afterFast.site.hours.mon, '10:00-18:00');
  const fastRow = await one<any>(env, "SELECT * FROM content_changes WHERE fast = 1");
  assert.equal(fastRow.status, 'validee');
  assert.equal(fastRow.validated_by, 'auto');
  assert.ok(await one(env, 'SELECT id FROM publications WHERE id = ?', fastRow.publication_id));

  // a form read before the fast change is stale: nothing saved
  const stale: any = await submitChanges(env, project, 'texts', { ...readSection(SITE, 'texts', 'fr'), hero_title: 'Salut' }, 'fr', 1);
  assert.equal(stale.ok, false);
  assert.ok(stale.conflict);
  assert.equal((await all(env, "SELECT id FROM content_changes WHERE status = 'en_attente'")).length, 0);

  // slow: two submissions make one pending changeset; the editor shows them
  const t1: any = await submitChanges(env, project, 'texts', { ...readSection(SITE, 'texts', 'fr'), hero_title: 'Salut' }, 'fr', 2);
  assert.deepEqual(t1, { ok: true, published: false, pending: true });
  const shown = await editableContent(env, 'pr_f');
  assert.equal(readSection(shown!.site, 'texts', 'fr').hero_title, 'Salut');
  await submitChanges(env, project, 'texts', { ...readSection(shown!.site, 'texts', 'fr'), hero_text: 'Nouveau texte' }, 'fr', 2);
  const pending = await all<any>(env, "SELECT * FROM content_changes WHERE status = 'en_attente'");
  assert.equal(pending.length, 1);
  assert.deepEqual(JSON.parse(pending[0].changes).map((c: any) => c.path), ['hero.title.fr', 'hero.text.fr']);
  assert.equal((await getContent(env, 'pr_f'))!.version, 2);

  // validated by the studio: applied, translated (dev), published
  const { publicationId } = await approveChange(env, pending[0].id, 'studio');
  const validated = (await getContent(env, 'pr_f'))!;
  assert.equal(validated.version, 3);
  assert.deepEqual(validated.site.hero.title, { fr: 'Salut', nl: '[nl] Salut' });
  const row = await one<any>(env, 'SELECT * FROM content_changes WHERE id = ?', pending[0].id);
  assert.equal(row.status, 'validee');
  assert.equal(row.publication_id, publicationId);

  // refused: a reason is required, the client is told
  await submitChanges(env, project, 'contact', { ...readSection(validated.site, 'contact', 'fr'), phone: '+32 2 999 99 99' }, 'fr', 3);
  const open = await one<any>(env, "SELECT id FROM content_changes WHERE status = 'en_attente'");
  await assert.rejects(refuseChange(env, open.id, '  '));
  await refuseChange(env, open.id, 'Ce numéro ne répond pas.');
  assert.equal((await one<any>(env, 'SELECT status, reason FROM content_changes WHERE id = ?', open.id)).reason, 'Ce numéro ne répond pas.');
  assert.ok(await one(env, "SELECT id FROM emails WHERE to_addr = 'client@test.example' AND html LIKE '%Ce numéro ne répond pas.%'"));

  // the founder cancels the fast change: the hours come back
  await revertChange(env, fastRow.id);
  assert.equal((await getContent(env, 'pr_f'))!.site.hours.mon, '09:00-18:00');
  assert.equal((await one<any>(env, 'SELECT status FROM content_changes WHERE id = ?', fastRow.id)).status, 'annulee');
});

test('no active subscription, no edit; a section outside the plan is refused', async () => {
  const off: any = await submitChanges(env, { ...project, sub_status: 'resilie' }, 'hours', readSection(SITE, 'hours', 'fr'), 'fr', 1);
  assert.equal(off.ok, false);
  const v = (await getContent(env, 'pr_f'))!.version;
  const quartz: any = await submitChanges(env, { ...project, plan: 'quartz' }, 'texts', { hero_title: 'X' }, 'fr', v);
  assert.equal(quartz.ok, false);
  assert.ok(quartz.errors.some((e: any) => e.field === 'section'));
});

test('a pending changeset is a « publication » task in Production, closed when the studio decides', async () => {
  const e = env; // ensureSchema runs once per process: same fake database, another project
  await ensureSchema(e);
  await run(e, "INSERT INTO clients (id, email, name, company, created_at) VALUES ('c_t', 'client-t@test.example', 'Cli', 'Atelier T', 1)");
  await run(e, "INSERT INTO projects (id, client_id, plan, status, sub_status, created_at, updated_at) VALUES ('pr_t', 'c_t', 'opale', 'livre', 'actif', 1, 1)");
  await saveContent(e, 'pr_t', { slug: 'atelier-t', site: SITE, expected: null, by: 'studio' });
  const p = { id: 'pr_t', plan: 'opale', sub_status: 'actif' };
  const tasks = () => all<any>(e, "SELECT * FROM tasks WHERE kind = 'publication' AND project_id = 'pr_t' ORDER BY created_at, rowid");

  // a fast change opens no publication task
  await submitChanges(e, p, 'hours', { ...readSection(SITE, 'hours', 'fr'), mon: '10:00-18:00' }, 'fr', 1);
  assert.equal((await tasks()).length, 0);

  // first slow edit: one open task; a second edit completes the same changeset, still one task
  await submitChanges(e, p, 'texts', { ...readSection(SITE, 'texts', 'fr'), hero_title: 'Salut' }, 'fr', 2);
  await submitChanges(e, p, 'texts', { ...readSection(SITE, 'texts', 'fr'), hero_title: 'Salut', hero_text: 'Neuf' }, 'fr', 2);
  let list = await tasks();
  assert.equal(list.length, 1);
  assert.equal(list[0].stage, 'validation');
  assert.equal(list[0].status, 'en_attente');
  assert.equal(list[0].title, 'Modification du contenu');
  const ch = await one<any>(e, "SELECT id FROM content_changes WHERE status = 'en_attente' AND project_id = 'pr_t'");
  assert.equal(JSON.parse(list[0].payload).change, ch.id);

  // validated: the task is closed
  await approveChange(e, ch.id, 'studio');
  list = await tasks();
  assert.equal(list[0].status, 'fait');

  // a refused changeset closes its own task too
  const v3 = (await getContent(e, 'pr_t'))!;
  await submitChanges(e, p, 'texts', { ...readSection(v3.site, 'texts', 'fr'), hero_title: 'Autre' }, 'fr', v3.version);
  const ch2 = await one<any>(e, "SELECT id FROM content_changes WHERE status = 'en_attente' AND project_id = 'pr_t'");
  await refuseChange(e, ch2.id, 'Le titre est trop long.');
  assert.deepEqual((await tasks()).map((t) => t.status), ['fait', 'fait']);

  // a changeset the client undoes entirely closes its task
  const v = (await getContent(e, 'pr_t'))!;
  await submitChanges(e, p, 'texts', { ...readSection(v.site, 'texts', 'fr'), hero_title: 'Encore' }, 'fr', v.version);
  await submitChanges(e, p, 'texts', { ...readSection(v.site, 'texts', 'fr') }, 'fr', v.version);
  assert.deepEqual((await tasks()).map((t) => t.status), ['fait', 'fait', 'fait']);
});
