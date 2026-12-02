// Agent API: the client's files for a job (logo, photos, clips filmed on site).
// GET /api/agent/files/<task-id>  → list of the project's files
// GET /api/agent/files/<file-id>  → the file itself
// Only for a project that has a job at the agents which the calling agent may see (its own, or free of its kinds).
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../lib/env';
import { authenticateAgent } from '../../../../lib/agentAuth';
import { taskVisibleTo } from '../../../../lib/agents';
import { all, one } from '../../../../lib/db';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals, params, url }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return Response.json({ error: 'non autorisé' }, { status: 401 });
  const id = String(params.id || '');

  if (id.startsWith('t_')) {
    const task = await one<any>(env, "SELECT id, project_id, kind, agent_id FROM tasks WHERE id = ? AND stage = 'agents'", id);
    if (!task?.project_id || !taskVisibleTo(task, agent)) return Response.json({ error: 'tâche introuvable, déjà rendue ou attribuée à un autre agent' }, { status: 404 });
    const [files, p] = await Promise.all([
      all<any>(env, 'SELECT id, name, type, size, created_at FROM files WHERE project_id = ? ORDER BY created_at', task.project_id),
      one<any>(env, 'SELECT logo_file_id FROM projects WHERE id = ?', task.project_id),
    ]);
    return Response.json({
      files: files.map((f) => ({ ...f, logo: f.id === p?.logo_file_id, url: `${url.origin}/api/agent/files/${f.id}` })),
    });
  }

  const file = await one<any>(env, 'SELECT * FROM files WHERE id = ?', id);
  if (!file) return new Response('Introuvable', { status: 404 });
  const jobs = await all<any>(env, "SELECT kind, agent_id FROM tasks WHERE project_id = ? AND stage = 'agents'", file.project_id);
  if (!jobs.some((t) => taskVisibleTo(t, agent))) return new Response('Introuvable', { status: 404 });
  const obj = await env.FILES.get(file.key);
  if (!obj) return new Response('Introuvable', { status: 404 });
  const type = String(file.type || 'application/octet-stream');
  const name = encodeURIComponent(String(file.name || 'fichier'));
  return new Response(obj.body, {
    headers: {
      'Content-Type': type,
      // an SVG logo is a document that could run scripts: always a download, never shown in place
      'Content-Disposition': `${type === 'image/svg+xml' ? 'attachment' : 'inline'}; filename*=UTF-8''${name}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'no-store',
    },
  });
};
