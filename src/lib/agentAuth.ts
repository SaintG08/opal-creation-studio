// Who is calling the agent API (/api/agent/*): header "Authorization: Bearer <token>".
// - an agent's own token (created in /admin/agents): that agent, with its kinds of work;
// - the shared AGENT_TOKEN (secret of the deployment): the historical agent, which sees every job as before.
import type { Env } from './env';
import { findAgentByToken, identityOf, touchAgent, safeEqual, LEGACY_AGENT, type AgentIdentity } from './agents.ts';

export type { AgentIdentity } from './agents.ts';

function bearer(request: Request): string {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

function isSharedToken(env: Env, given: string) {
  const token = env.AGENT_TOKEN;
  return !!token && token.length >= 20 && !!given && safeEqual(given, token);
}

/**
 * The calling agent, or null when the token is missing, unknown or belongs to a deactivated agent.
 * Each call with an agent token updates its "last activity" (at most once a minute).
 */
export async function authenticateAgent(env: Env, request: Request): Promise<AgentIdentity | null> {
  const given = bearer(request);
  if (!given) return null;
  if (isSharedToken(env, given)) return { ...LEGACY_AGENT };
  const row = await findAgentByToken(env, given);
  if (!row) return null;
  await touchAgent(env, row.id);
  return identityOf(row);
}

/** Shared AGENT_TOKEN only. Kept for routes that have not moved to authenticateAgent yet. */
export function agentAuthorized(env: Env, request: Request) {
  return isSharedToken(env, bearer(request));
}
