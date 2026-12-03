// Agent API: the content of a client site (the JSON of clients/<slug>/site.json), kept by the studio.
// GET /api/agent/site/<project-id>  → { slug, version, site, photos }   (404 when nothing is stored yet)
// PUT /api/agent/site/<project-id>  body { slug, version, site }      → 200 { version } or 409 { current }
//   `version` is the version the content was based on (null for the first push). A push based on an older
//   version is refused (409): pull, merge, push again. Nothing is ever overwritten silently.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../lib/env';
import { authenticateAgent } from '../../../../lib/agentAuth';
import { logEvent } from '../../../../lib/workflow';
import { getContent, saveContent, listPhotos, agentMaySee, SLUG, CONTENT_MAX } from '../../../../lib/siteContent';

export const prerender = false;
const fail = (error: string, status: number) => Response.json({ error }, { status });

export const GET: APIRoute = async ({ request, locals, params }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return fail('non autorisé', 401);
  const id = String(params.id || '');
  if (!(await agentMaySee(env, agent, id))) return fail('projet introuvable ou réservé à un autre agent', 404);
  const c = await getContent(env, id);
  if (!c) return fail('aucun contenu enregistré pour ce site', 404);
  return Response.json({ slug: c.slug, version: c.version, site: c.site, photos: await listPhotos(env, id) });
};

export const PUT: APIRoute = async ({ request, locals, params }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return fail('non autorisé', 401);
  const id = String(params.id || '');
  if (!(await agentMaySee(env, agent, id))) return fail('projet introuvable ou réservé à un autre agent', 404);
  if (Number(request.headers.get('content-length') || 0) > CONTENT_MAX) return fail('contenu trop lourd (1 Mo maximum)', 413);
  const text = await request.text();
  if (text.length > CONTENT_MAX) return fail('contenu trop lourd (1 Mo maximum)', 413);
  let body: any;
  try { body = JSON.parse(text); } catch { return fail('JSON illisible', 400); }
  const slug = String(body?.slug || '');
  if (!SLUG.test(slug)) return fail('slug invalide (minuscules, chiffres et tirets)', 400);
  if (!body?.site || typeof body.site !== 'object' || Array.isArray(body.site)) return fail('site manquant', 400);
  const v = body.version;
  if (v != null && !(Number.isInteger(v) && v > 0)) return fail('version invalide', 400);
  const r = await saveContent(env, id, { slug, site: body.site, expected: v ?? null, by: agent.legacy ? 'studio' : `agent:${agent.agentId}` });
  if (!r.ok) return Response.json({ error: 'le contenu a changé depuis votre version : récupérez-le, fusionnez, puis renvoyez', current: r.current }, { status: 409 });
  await logEvent(env, id, 'agent', `Contenu du site enregistré (version ${r.version})`);
  return Response.json({ version: r.version });
};
