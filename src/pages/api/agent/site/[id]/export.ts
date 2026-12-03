// Agent API: the downloadable copy of a client site (a zip of the built site), made by the CI after each
// publication. The client can download the newest one from its space; the last three are kept.
// PUT /api/agent/site/<project-id>/export?version=N  body: the zip (25 Mo maximum)
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../../lib/env';
import { authenticateAgent } from '../../../../../lib/agentAuth';
import { agentMaySee, exportKey, keepLastExports, EXPORT_MAX } from '../../../../../lib/siteContent';

export const prerender = false;
const fail = (error: string, status: number) => Response.json({ error }, { status });

export const PUT: APIRoute = async ({ request, locals, params, url }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return fail('non autorisé', 401);
  const id = String(params.id || '');
  if (!(await agentMaySee(env, agent, id))) return fail('projet introuvable ou réservé à un autre agent', 404);
  const version = Number(url.searchParams.get('version'));
  if (!Number.isInteger(version) || version < 1) return fail('version manquante (?version=N)', 400);
  if (Number(request.headers.get('content-length') || 0) > EXPORT_MAX) return fail('archive trop lourde (25 Mo maximum)', 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > EXPORT_MAX) return fail('archive vide ou trop lourde (25 Mo maximum)', 400);
  // a zip starts with "PK\x03\x04"
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)) return fail("ce n'est pas une archive zip", 415);
  await env.FILES.put(exportKey(id, version), bytes, { httpMetadata: { contentType: 'application/zip' } });
  await keepLastExports(env, id, 3);
  return Response.json({ ok: true, version, size: bytes.byteLength });
};
