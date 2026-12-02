// Agent API: store a finished file (screenshot, text, clip) for the job's project in R2.
// POST /api/agent/upload/<task-id> with the raw file as body, headers X-File-Name and Content-Type.
// Answer: { id, url }; the url opens for the client (owner) and the admin only.
// A named agent may only upload for its own jobs or for free jobs of its kinds.
import type { APIRoute } from 'astro';
import { getEnv, siteUrl } from '../../../../lib/env';
import { authenticateAgent } from '../../../../lib/agentAuth';
import { taskVisibleTo } from '../../../../lib/agents';
import { getTask, logEvent } from '../../../../lib/workflow';
import { run, uid, now } from '../../../../lib/db';

export const prerender = false;
const MAX = 95 * 1024 * 1024; // below the 100 MB request limit of Cloudflare
const OK = /^(video\/mp4|text\/plain|image\/(jpeg|png|webp))$/;

export const POST: APIRoute = async ({ request, locals, params }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return Response.json({ error: 'non autorisé' }, { status: 401 });
  const task = await getTask(env, String(params.id));
  if (!task?.project_id || task.stage !== 'agents' || !taskVisibleTo(task, agent)) {
    return Response.json({ error: 'tâche introuvable, déjà rendue ou attribuée à un autre agent' }, { status: 404 });
  }
  const type = (request.headers.get('content-type') || '').split(';')[0].trim();
  if (!OK.test(type)) return Response.json({ error: 'type refusé (mp4, txt, jpeg, png, webp)' }, { status: 415 });
  const size = Number(request.headers.get('content-length') || 0);
  if (size > MAX) return Response.json({ error: 'fichier trop lourd (95 Mo maximum)' }, { status: 413 });
  const body = await request.arrayBuffer();
  if (!body.byteLength || body.byteLength > MAX) return Response.json({ error: 'fichier vide ou trop lourd' }, { status: 400 });

  let raw = request.headers.get('x-file-name') || 'fichier';
  try { raw = decodeURIComponent(raw); } catch { /* keep the raw name */ }
  const name = raw.replace(/[^\w.\-]+/g, '_').slice(-80) || 'fichier';
  const id = uid('f_');
  const key = `projects/${task.project_id}/${id}-${name}`;
  await env.FILES.put(key, body, { httpMetadata: { contentType: type } });
  await run(env, 'INSERT INTO files (id, project_id, key, name, size, type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, task.project_id, key, name, body.byteLength, type, now());
  await logEvent(env, task.project_id, 'agent', `Fichier rendu${agent.legacy ? '' : ` par ${agent.name}`} : ${name}`);
  return Response.json({ ok: true, id, url: `${siteUrl(env)}/api/files/${id}` });
};
