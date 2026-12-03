// The content of each client site, kept by the studio (D1 table site_content) instead of only on the
// founder's computer: the same JSON as clients/<slug>/site.json, with a version number.
// Every write names the version it was based on; a write based on an older version is refused, so the
// studio (CLI push) and the client (« Modifier mon contenu ») can never overwrite each other silently.
// Photos and exports live in R2 under sites/<projectId>/.
import type { Env } from './env';
import { one, all, run, now } from './db.ts';
import { taskVisibleTo } from './agents.ts';

export interface SiteContent { slug: string; site: any; version: number }
export type SaveResult = { ok: true; version: number } | { ok: false; current: number };

/** A write may go ahead when nothing is stored yet, or when it was based on the stored version. */
export function canWrite(current: number | null, expected: number | null | undefined): boolean {
  if (current == null) return expected == null;
  return expected === current;
}

export const PHOTO_NAME = /^[a-z0-9][a-z0-9-]{0,60}\.(jpe?g|png|webp)$/;
/** A photo of the site, or its logo: the only SVG allowed (checked as a safe drawing when stored). */
export const isPhotoName = (n: string) => PHOTO_NAME.test(n) || n === 'logo.svg';
export const photoKey = (projectId: string, name: string) => `sites/${projectId}/photos/${name}`;
export const exportKey = (projectId: string, version: number) => `sites/${projectId}/export/site-${version}.zip`;
export const PHOTO_MAX = 10 * 1024 * 1024;
export const EXPORT_MAX = 25 * 1024 * 1024;

export async function getContent(env: Env, projectId: string): Promise<SiteContent | null> {
  const r = await one<any>(env, 'SELECT slug, json, version FROM site_content WHERE project_id = ?', projectId);
  if (!r) return null;
  let site: any = {};
  try { site = JSON.parse(r.json); } catch { /* a broken row reads as empty content */ }
  return { slug: r.slug, site, version: Number(r.version) };
}

/**
 * Saves the content when `expected` is the stored version (null for the first save). One SQL statement
 * decides, so two writers based on the same version cannot both win.
 */
export async function saveContent(env: Env, projectId: string, o: { slug: string; site: any; expected: number | null; by: string }): Promise<SaveResult> {
  const json = JSON.stringify(o.site);
  const at = now();
  const r = o.expected == null
    ? await run(env, 'INSERT INTO site_content (project_id, slug, json, version, updated_at, updated_by) VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT(project_id) DO NOTHING',
      projectId, o.slug, json, at, o.by)
    : await run(env, 'UPDATE site_content SET slug = ?, json = ?, version = version + 1, updated_at = ?, updated_by = ? WHERE project_id = ? AND version = ?',
      o.slug, json, at, o.by, projectId, o.expected);
  const current = await one<any>(env, 'SELECT version FROM site_content WHERE project_id = ?', projectId);
  if (Number(r?.meta?.changes) === 1) return { ok: true, version: Number(current?.version ?? 1) };
  return { ok: false, current: Number(current?.version ?? 0) };
}

/** The photo names stored for a site, sorted. */
export async function listPhotos(env: Env, projectId: string): Promise<string[]> {
  const prefix = photoKey(projectId, '');
  const r = await env.FILES.list({ prefix });
  return (r?.objects ?? []).map((o: { key: string }) => o.key.slice(prefix.length)).filter((n: string) => isPhotoName(n)).sort();
}

/** Keeps the `keep` most recent exports of a site (by version number) and deletes the others. */
export async function keepLastExports(env: Env, projectId: string, keep = 3) {
  const prefix = `sites/${projectId}/export/`;
  const r = await env.FILES.list({ prefix });
  const versions = (r?.objects ?? [])
    .map((o: { key: string }) => Number(/site-(\d+)\.zip$/.exec(o.key)?.[1]))
    .filter((v: number) => Number.isInteger(v))
    .sort((a: number, b: number) => b - a);
  const old = versions.slice(keep).map((v: number) => exportKey(projectId, v));
  if (old.length) await env.FILES.delete(old);
}

/** The newest export of a site, or null. */
export async function lastExport(env: Env, projectId: string): Promise<{ key: string; version: number; size: number } | null> {
  const r = await env.FILES.list({ prefix: `sites/${projectId}/export/` });
  let best: { key: string; version: number; size: number } | null = null;
  for (const o of r?.objects ?? []) {
    const v = Number(/site-(\d+)\.zip$/.exec(o.key)?.[1]);
    if (Number.isInteger(v) && (!best || v > best.version)) best = { key: o.key, version: v, size: Number(o.size) || 0 };
  }
  return best;
}

export const SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/;
export const CONTENT_MAX = 1024 * 1024; // 1 Mo of JSON

/**
 * May this agent read and write the site of this project? The shared token (the founder's CLI) may;
 * a named agent only for a project it is assigned to or that has a job at the agents it may see.
 */
export async function agentMaySee(env: Env, agent: { agentId: string | null; kinds: readonly string[] | null; legacy: boolean }, projectId: string): Promise<boolean> {
  const p = await one<any>(env, 'SELECT id, agent_id FROM projects WHERE id = ?', projectId);
  if (!p) return false;
  if (agent.legacy) return true;
  if (agent.agentId && p.agent_id === agent.agentId) return true;
  const jobs = await all<any>(env, "SELECT kind, agent_id FROM tasks WHERE project_id = ? AND stage = 'agents'", projectId);
  return jobs.some((t) => taskVisibleTo(t, agent as any));
}
