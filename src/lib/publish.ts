// Publications of the client sites. A publication asks the GitHub workflow (.github/workflows/publish-site.yml)
// to pull the site's content from the studio, build it and put it online, or to put the offline page in its
// place (mode offline, at the end of a subscription). The workflow reports back through the agent API
// (POST /api/agent/publications/<id>). Without the GitHub secrets (local test) the publication stays « local »:
// the founder runs `npm run site -- ci <id>` by hand.
import type { Env } from './env';
import { one, all, run, uid, now } from './db.ts';
import { mail, sendEmail } from './email.ts';

export type PublicationMode = 'publish' | 'offline';
export type PublicationStatus = 'a_publier' | 'local' | 'en_cours' | 'en_ligne' | 'echec';

/** « 2026-12-31 » → « 2027-01-01 » (calendar day, no time zone involved). */
export function dayKeyAfter(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Today as « YYYY-MM-DD » in Brussels. */
export const brusselsDay = (ms = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const availabilityItems = (site: any): any[] =>
  Array.isArray(site?.availability) ? site.availability : Array.isArray(site?.availability?.items) ? site.availability.items : [];

/**
 * The sites whose built pages change today because of a date: a notice that starts today, a notice that ended
 * yesterday, an availability dated yesterday (it must disappear). The daily rebuild republishes them.
 */
export function datedRebuildsDue(sites: { projectId: string; site: any }[], todayKey: string): string[] {
  const out: string[] = [];
  for (const { projectId, site } of sites) {
    const n = site?.notice;
    const hits = [
      DAY.test(n?.from || '') && n.from === todayKey,
      DAY.test(n?.to || '') && dayKeyAfter(n.to) === todayKey,
      availabilityItems(site).some((a) => DAY.test(a?.date || '') && dayKeyAfter(a.date) === todayKey),
    ];
    if (hits.some(Boolean)) out.push(projectId);
  }
  return out;
}

/** Queues a publication; dispatches the GitHub workflow when its secrets are set, else stays local. */
export async function createPublication(env: Env, projectId: string, mode: PublicationMode): Promise<{ id: string; status: PublicationStatus }> {
  const id = uid('pub_');
  const c = await one<any>(env, 'SELECT version FROM site_content WHERE project_id = ?', projectId);
  const remote = !!(env.GITHUB_DISPATCH_TOKEN && env.GITHUB_REPO);
  let status: PublicationStatus = remote ? 'a_publier' : 'local';
  let error: string | null = null;
  await run(env, 'INSERT INTO publications (id, project_id, version, mode, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id, projectId, c?.version ?? null, mode, status, now());
  if (remote) {
    try {
      const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`, Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json', 'User-Agent': 'opal-creation-studio',
        },
        body: JSON.stringify({ event_type: 'publish-site', client_payload: { publication: id } }),
      });
      if (!r.ok) error = `GitHub a refusé la publication (${r.status})`;
    } catch {
      error = 'GitHub injoignable';
    }
    if (error) {
      // the founder can still run it by hand: npm run site -- ci <id>
      status = 'local';
      await run(env, 'UPDATE publications SET status = ?, error = ? WHERE id = ?', status, error, id);
    }
  }
  await run(env, 'INSERT INTO events (id, project_id, actor, message, created_at) VALUES (?, ?, ?, ?, ?)',
    uid('e_'), projectId, 'systeme', mode === 'offline' ? 'Mise hors ligne demandée' : `Publication demandée${status === 'local' ? ' (à lancer à la main)' : ''}`, now());
  return { id, status };
}

/** A line in the founder's feed (info task, already done). */
export const adminNote = (env: Env, projectId: string | null, title: string, summary = '') =>
  run(env, `INSERT INTO tasks (id, project_id, kind, stage, lane, status, title, summary, agent, payload, created_at, updated_at)
    VALUES (?, ?, 'info', 'info', 'normal', 'fait', ?, ?, '', '{}', ?, ?)`, uid('t_'), projectId, title, summary, now(), now());

/** The workflow reports: started (en_cours), online (en_ligne) or failed (echec). Safe to call twice. */
export async function finishPublication(env: Env, id: string, r: { status: 'en_cours' | 'en_ligne' | 'echec'; run_url?: string; error?: string }) {
  const pub = await one<any>(env, 'SELECT * FROM publications WHERE id = ?', id);
  if (!pub) throw new Error('Publication introuvable.');
  const runUrl = typeof r.run_url === 'string' && /^https:\/\//.test(r.run_url) ? r.run_url.slice(0, 300) : pub.run_url ?? null;
  if (r.status === 'en_cours') {
    await run(env, "UPDATE publications SET status = 'en_cours', run_url = ? WHERE id = ?", runUrl, id);
    return;
  }
  if (pub.status === 'en_ligne' || pub.status === 'echec') return;
  const error = r.status === 'echec' ? String(r.error || 'échec sans détail').slice(0, 500) : null;
  await run(env, 'UPDATE publications SET status = ?, run_url = ?, error = ?, finished_at = ? WHERE id = ?', r.status, runUrl, error, now(), id);
  const p = await one<any>(env, 'SELECT p.id, p.live_url, c.email, c.name, c.company FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.id = ?', pub.project_id);
  const who = p?.company || p?.name || pub.project_id;
  const event = (message: string) => run(env, 'INSERT INTO events (id, project_id, actor, message, created_at) VALUES (?, ?, ?, ?, ?)', uid('e_'), pub.project_id, 'systeme', message, now());

  if (r.status === 'echec') {
    await event(`Publication échouée : ${error}`);
    await adminNote(env, pub.project_id, `Publication échouée — ${who}`, `${error}${runUrl ? ` · ${runUrl}` : ''}. Relancez-la depuis Modifications, ou à la main : npm run site -- ci ${id}`);
    return;
  }
  if (pub.mode === 'offline') {
    await event('Site mis hors ligne');
    return;
  }
  const changes = await all<any>(env, "SELECT id FROM content_changes WHERE publication_id = ? AND status = 'validee'", id);
  await run(env, "UPDATE content_changes SET status = 'publiee' WHERE publication_id = ? AND status = 'validee'", id);
  await event(changes.length ? `Modification${changes.length > 1 ? 's' : ''} en ligne (version ${pub.version ?? '—'})` : `Site republié (version ${pub.version ?? '—'})`);
  if (changes.length && p?.email) {
    const m = mail.contentLive(env, p.live_url || undefined);
    await sendEmail(env, p.email, m.subject, m.html);
  }
}

/**
 * The daily rebuild: queues a `publish` publication for every site with an active subscription whose pages
 * change today because of a date (see datedRebuildsDue). A site already queued today is skipped. Returns the
 * new publication ids.
 */
export async function queueDatedRebuilds(env: Env, todayKey = brusselsDay()): Promise<string[]> {
  const rows = await all<any>(env, `SELECT c.project_id, c.json FROM site_content c JOIN projects p ON p.id = c.project_id
    WHERE p.sub_status IN ('actif', 'resiliation_prevue')`);
  const sites = rows.map((r) => {
    let site: any = {};
    try { site = JSON.parse(r.json); } catch { /* a broken row has nothing dated */ }
    return { projectId: r.project_id as string, site };
  });
  const ids: string[] = [];
  for (const projectId of datedRebuildsDue(sites, todayKey)) {
    const last = await one<any>(env, "SELECT created_at FROM publications WHERE project_id = ? AND mode = 'publish' ORDER BY created_at DESC LIMIT 1", projectId);
    if (last && brusselsDay(Number(last.created_at)) === todayKey) continue;
    ids.push((await createPublication(env, projectId, 'publish')).id);
  }
  return ids;
}
