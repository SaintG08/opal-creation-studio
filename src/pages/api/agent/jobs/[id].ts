// Agent API — take a job ("start") or hand in the result ("result": link + summary → validation box).
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../lib/env';
import { agentAuthorized } from '../../../../lib/agentAuth';
import { getTask, agentStart, agentSubmit } from '../../../../lib/workflow';
import { safeUrl } from '../../../../lib/urls';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, params }) => {
  const env = getEnv(locals);
  if (!agentAuthorized(env, request)) return Response.json({ error: 'non autorisé' }, { status: 401 });
  const task = await getTask(env, String(params.id));
  if (!task || task.stage !== 'agents') return Response.json({ error: 'tâche introuvable ou déjà rendue' }, { status: 404 });
  let body: any = {};
  try { body = await request.json(); } catch { /* empty body */ }
  if (body.action === 'start') {
    await agentStart(env, task);
    return Response.json({ ok: true, status: 'en_cours' });
  }
  if (body.action === 'result') {
    const url = safeUrl(body.url);
    if (!url) return Response.json({ error: 'url https:// obligatoire' }, { status: 400 });
    await agentSubmit(env, task, url, String(body.summary || '').slice(0, 1000), String(body.agent || 'agent').slice(0, 60));
    return Response.json({ ok: true, status: 'en_validation' });
  }
  return Response.json({ error: 'action attendue : start ou result' }, { status: 400 });
};
