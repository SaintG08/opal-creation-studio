import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d1, r2 } from './support/fakes.ts';
import { ensureSchema } from '../src/lib/db.ts';
import {
  canWrite, getContent, saveContent, photoKey, exportKey, PHOTO_NAME, isPhotoName, listPhotos, keepLastExports,
} from '../src/lib/siteContent.ts';

test('a write wins only from the version it was based on', () => {
  assert.equal(canWrite(null, null), true);
  assert.equal(canWrite(null, undefined), true);
  assert.equal(canWrite(7, 7), true);
  assert.equal(canWrite(8, 7), false);
  assert.equal(canWrite(7, undefined), false);
  assert.equal(canWrite(7, null), false);
});

test('photo names are plain lowercase files', () => {
  for (const ok of ['hero.webp', 'galerie-1.jpg', 'a.jpeg', 'logo-2.png']) assert.match(ok, PHOTO_NAME, ok);
  for (const bad of ['../x.jpg', 'a.svg', 'A.JPG', '.hidden.png', 'a b.png', 'x.webp/..', '']) assert.doesNotMatch(bad, PHOTO_NAME, bad);
});

test('storage keys', () => {
  assert.equal(photoKey('pr_1', 'hero.webp'), 'sites/pr_1/photos/hero.webp');
  assert.equal(exportKey('pr_1', 4), 'sites/pr_1/export/site-4.zip');
});

const env = { DB: d1(), FILES: r2() } as any;

test('content: first save creates version 1, then each save needs the version it read', async () => {
  await ensureSchema(env);
  assert.equal(await getContent(env, 'pr_a'), null);
  const first = await saveContent(env, 'pr_a', { slug: 'salon-a', site: { name: 'A' }, expected: null, by: 'agent' });
  assert.deepEqual(first, { ok: true, version: 1 });
  const again = await saveContent(env, 'pr_a', { slug: 'salon-a', site: { name: 'A2' }, expected: null, by: 'agent' });
  assert.deepEqual(again, { ok: false, current: 1 });
  const second = await saveContent(env, 'pr_a', { slug: 'salon-a', site: { name: 'A2' }, expected: 1, by: 'client' });
  assert.deepEqual(second, { ok: true, version: 2 });
  const c = await getContent(env, 'pr_a');
  assert.deepEqual(c, { slug: 'salon-a', site: { name: 'A2' }, version: 2 });
});

test('content: two writers from the same version, only one wins and nothing is overwritten', async () => {
  await saveContent(env, 'pr_b', { slug: 'b', site: { v: 0 }, expected: null, by: 'agent' });
  const [x, y] = await Promise.all([
    saveContent(env, 'pr_b', { slug: 'b', site: { v: 'studio' }, expected: 1, by: 'agent' }),
    saveContent(env, 'pr_b', { slug: 'b', site: { v: 'client' }, expected: 1, by: 'client' }),
  ]);
  assert.equal([x, y].filter((r) => r.ok).length, 1);
  const loser = [x, y].find((r) => !r.ok) as { ok: false; current: number };
  assert.equal(loser.current, 2);
  const c = await getContent(env, 'pr_b');
  assert.deepEqual(c?.site, { v: 'studio' });
});

test('photos are listed by name, and only the last three exports are kept', async () => {
  await env.FILES.put(photoKey('pr_a', 'hero.webp'), new Uint8Array([1]));
  await env.FILES.put(photoKey('pr_a', 'galerie-1.jpg'), new Uint8Array([1]));
  await env.FILES.put(photoKey('pr_b', 'other.jpg'), new Uint8Array([1]));
  await env.FILES.put(photoKey('pr_a', 'logo.svg'), new Uint8Array([1]));
  assert.deepEqual(await listPhotos(env, 'pr_a'), ['galerie-1.jpg', 'hero.webp', 'logo.svg']);
  for (const v of [1, 2, 3, 4, 5]) await env.FILES.put(exportKey('pr_a', v), new Uint8Array([v]));
  await keepLastExports(env, 'pr_a', 3);
  const left = [...env.FILES.store.keys()].filter((k: string) => k.startsWith('sites/pr_a/export/')).sort();
  assert.deepEqual(left, [exportKey('pr_a', 3), exportKey('pr_a', 4), exportKey('pr_a', 5)]);
});

test('the logo may be an SVG, no other photo', () => {
  assert.equal(isPhotoName('logo.svg'), true);
  assert.equal(isPhotoName('hero.webp'), true);
  for (const bad of ['a.svg', 'logo.SVG', 'logo2.svg', '../logo.svg']) assert.equal(isPhotoName(bad), false, bad);
});
