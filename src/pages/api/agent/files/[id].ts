// Agent API — the client's files for a job (photos, clips filmed on site).
// GET /api/agent/files/<task-id>  → list of the project's files
// GET /api/agent/files/<file-id>  → the file itself (only files of a project that has work at the agents)
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../lib/env';
import { agentAuthorized } from '../../../../lib/agentAuth';
import { all, one } from '../../../../lib/db';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals, params, url }) => {
  const env = getEnv(locals);
  if (!agentAuthorized(env, request)) return Response.json({ error: 'non autorisé' }, { status: 401 });
  const id = String(params.id || '');
  if (id.startsWith('t_')) {
    const task = await one<any>(env, "SELECT project_id FROM tasks WHERE id = ? AND stage = 'agents'", id);
    if (!task?.project_id) return Response.json({ error: 'tâche introuvable ou déjà rendue' }, { status: 404 });
    const files = await all<any>(env, 'SELECT id, name, type, size, created_at FROM files WHERE project_id = ? ORDER BY created_at', task.project_id);
    return Response.json({ files: files.map((f) => ({ ...f, url: `${url.origin}/api/agent/files/${f.id}` })) });
  }
  const file = await one<any>(env,
    "SELECT files.* FROM files WHERE files.id = ? AND EXISTS (SELECT 1 FROM tasks WHERE tasks.project_id = files.project_id AND tasks.stage = 'agents')", id);
  if (!file) return new Response('Introuvable', { status: 404 });
  const obj = await env.FILES.get(file.key);
  if (!obj) return new Response('Introuvable', { status: 404 });
  return new Response(obj.body, { headers: { 'Content-Type': file.type || 'application/octet-stream', 'Cache-Control': 'no-store' } });
};
