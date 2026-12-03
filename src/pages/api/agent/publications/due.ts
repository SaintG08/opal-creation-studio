// Agent API: the daily rebuild (called once a day by the scheduled GitHub workflow, studio token only).
// POST /api/agent/publications/due  → { ids: [...] }  one `publish` publication per site whose pages change
//   today because of a date (notice starting or ended, availability passed), subscription active.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../../lib/env';
import { authenticateAgent } from '../../../../lib/agentAuth';
import { queueDatedRebuilds } from '../../../../lib/publish';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return Response.json({ error: 'non autorisé' }, { status: 401 });
  if (!agent.legacy) return Response.json({ error: 'réservé au jeton du studio' }, { status: 403 });
  return Response.json({ ids: await queueDatedRebuilds(env) });
};
