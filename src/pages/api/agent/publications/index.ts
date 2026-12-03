// Agent API: the publication queue of the client sites (see src/lib/publish.ts).
// GET /api/agent/publications?status=a_publier  → { publications: [{ id, project_id, slug, version, mode, status, created_at }] }
//   Without ?status, the 50 latest. A named agent only sees the projects it may see.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../lib/env';
import { authenticateAgent } from '../../../../lib/agentAuth';
import { all } from '../../../../lib/db';
import { agentMaySee } from '../../../../lib/siteContent';

export const prerender = false;
const STATUSES = ['a_publier', 'local', 'en_cours', 'en_ligne', 'echec'];

export const GET: APIRoute = async ({ request, locals, url }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return Response.json({ error: 'non autorisé' }, { status: 401 });
  const status = url.searchParams.get('status');
  if (status && !STATUSES.includes(status)) return Response.json({ error: `statut inconnu (${STATUSES.join(', ')})` }, { status: 400 });
  const rows = await all<any>(env, `SELECT p.id, p.project_id, c.slug, p.version, p.mode, p.status, p.created_at
    FROM publications p LEFT JOIN site_content c ON c.project_id = p.project_id
    ${status ? 'WHERE p.status = ?' : ''} ORDER BY p.created_at ${status ? 'ASC' : 'DESC'} LIMIT 50`, ...(status ? [status] : []));
  const publications = [];
  for (const r of rows) if (await agentMaySee(env, agent, r.project_id)) publications.push(r);
  return Response.json({ publications });
};
