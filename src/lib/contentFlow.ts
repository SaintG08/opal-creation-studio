// The life of a client's content edit (spec §7-8). The client sends a section of the editor:
//   - notice, hours, availability (« fast ») go online at once; the founder is told and can cancel;
//   - everything else waits in ONE pending changeset per client (a new edit completes it) until the studio
//     validates it (published, translated) or refuses it (with a reason, emailed to the client).
// The content is versioned (site_content): a form read from an older version is refused, nothing is saved.
import type { Env } from './env';
import { isDev } from './env.ts';
import { one, run, uid, now } from './db.ts';
import { mail, sendEmail } from './email.ts';
import { getContent, saveContent } from './siteContent.ts';
import { buildChangeset, splitFast, applyChanges, translatablePaths, SECTIONS, type Change, type SectionId } from './edits.ts';
import { aiTranslator, devTranslator, translateInto, type Translator } from './translate.ts';
import { createPublication, adminNote, brusselsDay } from './publish.ts';
import { isPlan, type PlanId } from './pricing.ts';

export type FieldError = { field: string; message: string };
export type SubmitResult = { ok: true; published: boolean; pending: boolean } | { ok: false; errors?: FieldError[]; conflict?: true };

const ACTIVE = ['actif', 'resiliation_prevue'];
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The form was read from another version of the content than the stored one. */
export const isStale = (baseVersion: number, currentVersion: number) => baseVersion !== currentVersion;

/** A new edit completes the pending one: same path → the first `before`, the last `after`; a change undone disappears. */
export function mergePending(open: Change[], incoming: Change[]): Change[] {
  const out = open.map((c) => ({ ...c }));
  for (const c of incoming) {
    const i = out.findIndex((o) => o.path === c.path);
    if (i >= 0) out[i] = { path: c.path, before: out[i].before, after: c.after };
    else out.push({ ...c });
  }
  return out.filter((c) => !eq(c.before, c.after));
}

const parseChanges = (s: unknown): Change[] => {
  try { const v = JSON.parse(String(s || '[]')); return Array.isArray(v) ? v : []; } catch { return []; }
};

const openChangeset = (env: Env, projectId: string) =>
  one<any>(env, "SELECT * FROM content_changes WHERE project_id = ? AND status = 'en_attente' AND fast = 0 ORDER BY created_at DESC LIMIT 1", projectId);

/** What the editor shows: the stored content with the client's pending edit applied. Null before the first content. */
export async function editableContent(env: Env, projectId: string) {
  const c = await getContent(env, projectId);
  if (!c) return null;
  const open = await openChangeset(env, projectId);
  const pending = open ? parseChanges(open.changes) : [];
  return { slug: c.slug, version: c.version, site: applyChanges(c.site, pending), pending, pendingId: (open?.id as string) ?? null };
}

async function who(env: Env, projectId: string) {
  const p = await one<any>(env, 'SELECT c.company, c.name, c.email FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.id = ?', projectId);
  return { label: p?.company || p?.name || projectId, email: (p?.email as string) || '' };
}

const event = (env: Env, projectId: string, actor: string, message: string) =>
  run(env, 'INSERT INTO events (id, project_id, actor, message, created_at) VALUES (?, ?, ?, ?, ?)', uid('e_'), projectId, actor, message, now());

async function insertChange(env: Env, projectId: string, baseVersion: number, changes: Change[], fast: boolean, reason: string | null = null) {
  const id = uid('ch_');
  await run(env, `INSERT INTO content_changes (id, project_id, base_version, changes, fast, status, reason, created_at)
    VALUES (?, ?, ?, ?, ?, 'en_attente', ?, ?)`, id, projectId, baseVersion, JSON.stringify(changes), fast ? 1 : 0, reason, now());
  return id;
}

/** A changeset waiting for the studio is also a Production task (kind « publication »), so the founder and the agents see it. */
const openTask = (env: Env, projectId: string, changeId: string, summary: string) =>
  run(env, `INSERT INTO tasks (id, project_id, kind, stage, lane, status, title, summary, agent, payload, created_at, updated_at)
    VALUES (?, ?, 'publication', 'validation', 'normal', 'en_attente', 'Modification du contenu', ?, '', ?, ?, ?)`,
  uid('t_'), projectId, summary, JSON.stringify({ change: changeId }), now(), now());

/** The changeset is decided (validated, refused, withdrawn): its Production task is closed. */
const closeTask = (env: Env, changeId: string) =>
  run(env, "UPDATE tasks SET status = 'fait', updated_at = ? WHERE kind = 'publication' AND status != 'fait' AND json_extract(payload, '$.change') = ?", now(), changeId);

/** Workers AI in production; in the local test the texts are only marked with their language. */
function translator(env: Env): Translator {
  if (isDev(env)) return devTranslator;
  return aiTranslator(env) ?? (async () => { throw new Error('Workers AI absent'); });
}

/** The client sends one section of the editor, read from content version `baseVersion`. */
export async function submitChanges(
  env: Env, project: { id: string; plan: string; sub_status?: string | null }, section: SectionId,
  values: Record<string, unknown>, lang: string, baseVersion: number,
): Promise<SubmitResult> {
  if (!ACTIVE.includes(String(project.sub_status || ''))) {
    return { ok: false, errors: [{ field: 'section', message: 'Activez votre abonnement Tranquillité pour modifier votre contenu.' }] };
  }
  const plan: PlanId = isPlan(project.plan) ? project.plan : 'quartz';
  const ed = await editableContent(env, project.id);
  if (!ed) return { ok: false, errors: [{ field: 'section', message: 'Votre contenu sera modifiable dès la mise en ligne de votre site.' }] };
  if (isStale(Number(baseVersion), ed.version)) return { ok: false, conflict: true };
  const r = buildChangeset(ed.site, section, values, plan, lang, brusselsDay());
  if (!r.ok) return { ok: false, errors: r.errors };
  if (!r.changes.length) return { ok: true, published: false, pending: !!ed.pendingId };

  const label = SECTIONS[section].label;
  const client = await who(env, project.id);
  const { fast, slow } = splitFast(r.changes);
  let published = false;
  let pending = !!ed.pendingId;

  if (fast.length) {
    const id = await insertChange(env, project.id, ed.version, fast, true);
    await approveChange(env, id, 'auto');
    published = true;
    await event(env, project.id, 'client', `Le client a publié : ${label}`);
    await adminNote(env, project.id, `Publié par le client — ${client.label}`, `${label}. Vous pouvez l'annuler depuis Modifications.`);
  }
  if (slow.length) {
    const version = (await getContent(env, project.id))?.version ?? ed.version;
    if (ed.pendingId) {
      const merged = mergePending(ed.pending, slow);
      if (merged.length) {
        await run(env, 'UPDATE content_changes SET changes = ?, base_version = ? WHERE id = ?', JSON.stringify(merged), version, ed.pendingId);
      } else {
        await run(env, "UPDATE content_changes SET status = 'annulee', decided_at = ? WHERE id = ?", now(), ed.pendingId);
        await closeTask(env, ed.pendingId);
      }
      pending = merged.length > 0;
      await event(env, project.id, 'client', `Le client complète sa modification : ${label}`);
    } else {
      const id = await insertChange(env, project.id, version, slow, false);
      pending = true;
      await event(env, project.id, 'client', `Le client propose une modification : ${label}`);
      await openTask(env, project.id, id, `${client.label} — ${label}. À relire dans Modifications.`);
    }
  }
  return { ok: true, published, pending };
}

/**
 * Puts a changeset online: applied on the current content (the studio may pass an `edited` version of it),
 * texts translated, saved (+1 version), published. A failed translation copies the main text and opens a
 * « Traduction à refaire » job.
 */
export async function approveChange(env: Env, changeId: string, by: 'auto' | 'studio', edited?: Change[]): Promise<{ publicationId: string }> {
  const ch = await one<any>(env, 'SELECT * FROM content_changes WHERE id = ?', changeId);
  if (!ch) throw new Error('Modification introuvable.');
  if (ch.status !== 'en_attente') throw new Error('Cette modification est déjà traitée.');
  const changes = edited ?? parseChanges(ch.changes);
  for (let attempt = 0; attempt < 3; attempt++) {
    const c = await getContent(env, ch.project_id);
    if (!c) throw new Error('Contenu du site introuvable.');
    const applied = applyChanges(c.site, changes);
    const langs: string[] = Array.isArray(applied.languages) ? applied.languages : [];
    const main = langs[0] || 'fr';
    const paths = translatablePaths(changes, main);
    const { site, failed } = paths.length && langs.length > 1
      ? await translateInto(applied, paths, main, langs, translator(env))
      : { site: applied, failed: false };
    const saved = await saveContent(env, ch.project_id, { slug: c.slug, site, expected: c.version, by: by === 'auto' ? 'client' : 'studio' });
    if (!saved.ok) continue; // the content moved under us: apply again on the new version
    const pub = await createPublication(env, ch.project_id, 'publish');
    await run(env, "UPDATE content_changes SET status = 'validee', validated_by = ?, publication_id = ?, changes = ?, decided_at = ? WHERE id = ?",
      by, pub.id, JSON.stringify(changes), now(), changeId);
    await closeTask(env, changeId);
    if (by === 'studio') await event(env, ch.project_id, 'toi', 'Modification de contenu validée');
    if (failed) {
      const client = await who(env, ch.project_id);
      await run(env, `INSERT INTO tasks (id, project_id, kind, stage, lane, status, title, summary, agent, payload, created_at, updated_at)
        VALUES (?, ?, 'modification', 'agents', 'normal', 'a_faire', ?, ?, '', ?, ?, ?)`,
        uid('t_'), ch.project_id, `Traduction à refaire — ${client.label}`,
        `La traduction automatique a échoué : le texte principal a été copié dans les autres langues. À traduire : ${paths.join(', ')}.`,
        JSON.stringify({ paths, change: changeId, publication: pub.id }), now(), now());
    }
    return { publicationId: pub.id };
  }
  throw new Error('Le contenu a changé plusieurs fois pendant la validation : réessayez.');
}

/** The studio does not publish a pending changeset; the client gets the reason. */
export async function refuseChange(env: Env, changeId: string, reason: string) {
  const why = String(reason || '').trim().slice(0, 1000);
  if (!why) throw new Error('Indiquez le motif du refus : le client le reçoit.');
  const ch = await one<any>(env, 'SELECT * FROM content_changes WHERE id = ?', changeId);
  if (!ch) throw new Error('Modification introuvable.');
  if (ch.status !== 'en_attente') throw new Error('Cette modification est déjà traitée.');
  await run(env, "UPDATE content_changes SET status = 'refusee', reason = ?, validated_by = 'studio', decided_at = ? WHERE id = ?", why, now(), changeId);
  await closeTask(env, changeId);
  const client = await who(env, ch.project_id);
  if (client.email) {
    const m = mail.contentRefused(env, why);
    await sendEmail(env, client.email, m.subject, m.html);
  }
  await event(env, ch.project_id, 'toi', `Modification de contenu refusée : ${why}`);
}

/** The founder cancels a change already online (a fast one, published by the client): its `before` values come back. */
export async function revertChange(env: Env, changeId: string) {
  const ch = await one<any>(env, 'SELECT * FROM content_changes WHERE id = ?', changeId);
  if (!ch) throw new Error('Modification introuvable.');
  if (ch.status !== 'validee' && ch.status !== 'publiee') throw new Error('Seule une modification en ligne peut être annulée.');
  const reverse = parseChanges(ch.changes).reverse().map((c) => ({ path: c.path, before: c.after, after: c.before }));
  const version = (await getContent(env, ch.project_id))?.version ?? 0;
  const id = await insertChange(env, ch.project_id, version, reverse, false, `Annulation de ${changeId}`);
  await approveChange(env, id, 'studio');
  await run(env, "UPDATE content_changes SET status = 'annulee', decided_at = ? WHERE id = ?", now(), changeId);
  await event(env, ch.project_id, 'toi', 'Modification du client annulée par le studio');
}
