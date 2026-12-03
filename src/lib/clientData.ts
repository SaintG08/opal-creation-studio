// Everything the client dashboard shows, loaded once per page: the client, their current project,
// payments, files, history and the follow-up of their modification tickets.
import type { Env } from './env';
import { one, all, parseObj } from './db';

export type TicketState = 'attente' | 'cours' | 'verification' | 'termine' | 'hors';
export const TICKET_LABEL: Record<TicketState, string> = { attente: 'En attente', cours: 'En cours', verification: 'En vérification', termine: 'Terminé', hors: 'Hors formule' };

export async function loadClient(env: Env, clientId: string) {
  const client = await one<any>(env, 'SELECT * FROM clients WHERE id = ?', clientId);
  const projects = await all<any>(env, 'SELECT * FROM projects WHERE client_id = ? ORDER BY created_at DESC', clientId);
  const p = projects[0] || null;
  if (!p) return { client, p, projects, payments: [], files: [], events: [], tickets: [] };
  const [payments, files, events, tasks] = await Promise.all([
    all<any>(env, 'SELECT * FROM payments WHERE project_id = ? ORDER BY created_at', p.id),
    all<any>(env, 'SELECT id, name, size, type, created_at FROM files WHERE project_id = ? ORDER BY created_at DESC', p.id),
    all<any>(env, 'SELECT * FROM events WHERE project_id = ? ORDER BY created_at DESC LIMIT 12', p.id),
    all<any>(env, "SELECT * FROM tasks WHERE project_id = ? AND kind = 'modification' ORDER BY created_at DESC LIMIT 60", p.id),
  ]);
  // one line per request: the agents' task, followed through its validation twin (payload.source)
  const twinOf = new Map<string, any>();
  for (const t of tasks) { const src = parseObj(t.payload).source; if (src) twinOf.set(src, t); }
  const tickets = tasks.filter((t) => !parseObj(t.payload).source && !/\(à corriger\)$/.test(t.title)).map((t) => {
    const twin = twinOf.get(t.id);
    let state: TicketState = 'attente';
    if (t.stage === 'agents') state = t.status === 'en_cours' ? 'cours' : 'attente';
    else if (t.status === 'valide') state = 'termine';
    else if (twin) state = twin.stage === 'validation' ? 'verification' : twin.status === 'valide' ? 'termine' : 'cours';
    if (t.scope === 'hors_formule') state = 'hors';
    const d = parseObj(t.payload);
    return { id: t.id, title: t.title, page: d.Page, type: d.Type, text: d.Changement, state, scope: (t.scope as string | null) ?? null, created_at: t.created_at, updated_at: (twin || t).updated_at };
  });
  return { client, p, projects, payments, files, events, tickets, tasks };
}

export const firstName = (name?: string) => (name || '').trim().split(/\s+/)[0] || '';
export const dateFr = (ms: number) => new Date(ms).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' });
export const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 60 ? `il y a ${Math.max(1, m)} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`;
};
