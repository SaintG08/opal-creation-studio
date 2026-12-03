// Agent API: one publication.
// GET  /api/agent/publications/<id>  → { id, project_id, slug, version, mode, status, run_url, error }
// POST /api/agent/publications/<id>  body { status: 'en_cours' | 'en_ligne' | 'echec', run_url?, error? } → { ok: true }
//   The GitHub workflow reports here: started, online, or failed. Reporting twice is harmless.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../lib/env';
import { authenticateAgent } from '../../../../lib/agentAuth';
import { one } from '../../../../lib/db';
import { agentMaySee } from '../../../../lib/siteContent';
import { finishPublication } from '../../../../lib/publish';

export const prerender = false;
const fail = (error: string, status: number) => Response.json({ error }, { status });

async function load(env: any, request: Request, id: string) {
  const agent = await authenticateAgent(env, request);
  if (!agent) return { error: fail('non autorisé', 401) };
  const pub = await one<any>(env, `SELECT p.id, p.project_id, c.slug, p.version, p.mode, p.status, p.run_url, p.error
    FROM publications p LEFT JOIN site_content c ON c.project_id = p.project_id WHERE p.id = ?`, id);
  if (!pub || !(await agentMaySee(env, agent, pub.project_id))) return { error: fail('publication introuvable', 404) };
  return { pub };
}

export const GET: APIRoute = async ({ request, locals, params }) => {
  const env = getEnv(locals);
  const r = await load(env, request, String(params.id || ''));
  return r.error ?? Response.json(r.pub);
};

export const POST: APIRoute = async ({ request, locals, params }) => {
  const env = getEnv(locals);
  const r = await load(env, request, String(params.id || ''));
  if (r.error) return r.error;
  let body: any;
  try { body = await request.json(); } catch { return fail('JSON illisible', 400); }
  if (!['en_cours', 'en_ligne', 'echec'].includes(body?.status)) return fail('statut attendu : en_cours, en_ligne ou echec', 400);
  await finishPublication(env, r.pub.id, {
    status: body.status,
    run_url: typeof body.run_url === 'string' ? body.run_url : undefined,
    error: typeof body.error === 'string' ? body.error : undefined,
  });
  return Response.json({ ok: true });
};
