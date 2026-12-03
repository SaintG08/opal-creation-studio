// Agent API: one photo of a client site, stored in R2 under sites/<project-id>/photos/<name>.
// GET /api/agent/site/<project-id>/photo/<name> → the image
// PUT /api/agent/site/<project-id>/photo/<name> → raw image body (jpeg, png or webp, 10 Mo); the real format is
//   read from the bytes and must match the name's extension.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../../../lib/env';
import { authenticateAgent } from '../../../../../../lib/agentAuth';
import { sniffLogo } from '../../../../../../lib/order';
import { agentMaySee, photoKey, PHOTO_NAME, PHOTO_MAX } from '../../../../../../lib/siteContent';

export const prerender = false;
const fail = (error: string, status: number) => Response.json({ error }, { status });
const TYPE_OF: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

async function guard(request: Request, locals: any, params: Record<string, string | undefined>) {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return { error: fail('non autorisé', 401) };
  const id = String(params.id || '');
  const name = String(params.name || '');
  if (!PHOTO_NAME.test(name)) return { error: fail('nom de photo invalide (minuscules, chiffres, tirets ; .jpg, .png ou .webp)', 400) };
  if (!(await agentMaySee(env, agent, id))) return { error: fail('projet introuvable ou réservé à un autre agent', 404) };
  return { env, id, name };
}

export const GET: APIRoute = async ({ request, locals, params }) => {
  const g = await guard(request, locals, params);
  if ('error' in g) return g.error!;
  const obj = await g.env.FILES.get(photoKey(g.id, g.name));
  if (!obj) return fail('photo introuvable', 404);
  return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType || TYPE_OF[g.name.split('.').pop()!], 'Cache-Control': 'private, no-store' } });
};

export const PUT: APIRoute = async ({ request, locals, params }) => {
  const g = await guard(request, locals, params);
  if ('error' in g) return g.error!;
  if (Number(request.headers.get('content-length') || 0) > PHOTO_MAX) return fail('photo trop lourde (10 Mo maximum)', 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > PHOTO_MAX) return fail('photo vide ou trop lourde (10 Mo maximum)', 400);
  const want = TYPE_OF[g.name.split('.').pop()!];
  if (sniffLogo(bytes) !== want) return fail("le fichier ne correspond pas à l'extension de son nom", 415);
  await g.env.FILES.put(photoKey(g.id, g.name), bytes, { httpMetadata: { contentType: want } });
  return Response.json({ ok: true, name: g.name, size: bytes.byteLength });
};
