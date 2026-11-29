import type { Env } from './env';

/** Agents authenticate with the secret AGENT_TOKEN (never shared with clients). */
export function agentAuthorized(env: Env, request: Request) {
  const token = env.AGENT_TOKEN;
  const header = request.headers.get('authorization') || '';
  if (!token || token.length < 20 || !header.startsWith('Bearer ')) return false;
  const given = header.slice(7);
  if (given.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}
