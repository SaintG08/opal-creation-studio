// Agent API: take a job ("start") or hand in the result ("result": link + summary → the founder's validation box).
// A named agent may only act on its own jobs or on free jobs of its kinds; "start" on a free job gives it to the agent.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../lib/env';
import { authenticateAgent } from '../../../../lib/agentAuth';
import { taskVisibleTo } from '../../../../lib/agents';
import { getTask, agentStart, agentSubmit } from '../../../../lib/workflow';
import { safeUrl } from '../../../../lib/urls';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, params }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return Response.json({ error: 'non autorisé' }, { status: 401 });
  const task = await getTask(env, String(params.id));
  // a job of another agent answers like a missing one: its existence is not disclosed
  if (!task || task.stage !== 'agents' || !taskVisibleTo(task, agent)) {
    return Response.json({ error: 'tâche introuvable, déjà rendue ou attribuée à un autre agent' }, { status: 404 });
  }
  let body: any = {};
  try { body = await request.json(); } catch { /* empty body */ }
  try {
    if (body.action === 'start') {
      await agentStart(env, task, agent.legacy ? null : agent);
      return Response.json({ ok: true, status: 'en_cours', assigned_to: agent.legacy ? task.agent_id || null : agent.agentId });
    }
    if (body.action === 'result') {
      const url = safeUrl(body.url);
      if (!url) return Response.json({ error: 'url https:// obligatoire' }, { status: 400 });
      const actor = agent.legacy ? String(body.agent || 'agent').slice(0, 60) : agent.name;
      await agentSubmit(env, task, url, String(body.summary || '').slice(0, 1000), actor, agent.legacy ? null : agent);
      return Response.json({ ok: true, status: 'en_validation' });
    }
  } catch (e: any) {
    // another agent took the free job a moment earlier
    return Response.json({ error: e?.message || 'action impossible' }, { status: 409 });
  }
  return Response.json({ error: 'action attendue : start ou result' }, { status: 400 });
};
