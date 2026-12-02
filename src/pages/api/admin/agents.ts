// The founder's actions on the named AI agents (src/lib/agents.ts): create, edit, new token, on/off,
// give a task or a whole dossier to an agent (or put it back in the shared queue).
// A clear token is never put in an address: it travels once, in a short-lived cookie read by /admin/agents.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { backTo, withMsg } from '../../../lib/back';
import { createAgent, updateAgent, regenerateToken, setAgentActive, assignTask, assignProject, getAgent } from '../../../lib/agents';

export const prerender = false;

/** Cookie that carries a token from this route to /admin/agents, which shows it once and deletes it (same name there). */
const TOKEN_COOKIE = 'ocs_agent_token';

export const POST: APIRoute = async ({ request, locals, redirect, cookies, url }) => {
  const env = getEnv(locals);
  if ((locals as any).session?.role !== 'admin') return redirect('/login', 303);
  const f = await request.formData();
  const back = backTo(request, '/admin/agents');
  const go = (k: 'ok' | 'erreur', m: string, hash = '') => redirect(withMsg(back, k, m) + hash, 303);
  const id = String(f.get('id') || '');
  const input = { name: f.get('name'), role: f.get('role'), kinds: f.getAll('kinds') };
  const reveal = (agentId: string, name: string, token: string) => {
    cookies.set(TOKEN_COOKIE, { id: agentId, name, token }, {
      path: '/admin/agents', httpOnly: true, sameSite: 'strict', secure: url.protocol === 'https:', maxAge: 300,
    });
  };
  try {
    switch (f.get('action')) {
      case 'create': {
        const { agent, token } = await createAgent(env, input);
        reveal(agent.id, agent.name, token);
        return redirect(withMsg('/admin/agents', 'ok', `Agent ${agent.name} créé. Copiez son jeton maintenant.`) + '#jeton', 303);
      }
      case 'update': {
        await updateAgent(env, id, input);
        return go('ok', 'Agent mis à jour.');
      }
      case 'regenerate': {
        const agent = await getAgent(env, id);
        if (!agent) return go('erreur', 'Agent introuvable.');
        const token = await regenerateToken(env, id);
        reveal(agent.id, agent.name, token);
        return redirect(withMsg('/admin/agents', 'ok', `Nouveau jeton pour ${agent.name}. L'ancien ne fonctionne plus.`) + '#jeton', 303);
      }
      case 'deactivate': {
        const freed = await setAgentActive(env, id, false);
        return go('ok', freed
          ? `Agent désactivé. ${freed} tâche${freed > 1 ? 's' : ''} ${freed > 1 ? 'reviennent' : 'revient'} dans la file commune.`
          : 'Agent désactivé. Son jeton est refusé dès maintenant.');
      }
      case 'activate': {
        await setAgentActive(env, id, true);
        return go('ok', 'Agent réactivé avec son jeton actuel.');
      }
      case 'assign_task': {
        const agentId = String(f.get('agent') || '') || null;
        await assignTask(env, String(f.get('task') || ''), agentId);
        const a = agentId ? await getAgent(env, agentId) : null;
        return go('ok', a ? `Tâche attribuée à ${a.name}.` : 'Tâche remise dans la file commune.');
      }
      case 'assign_project': {
        const agentId = String(f.get('agent') || '') || null;
        await assignProject(env, String(f.get('project') || ''), agentId);
        const a = agentId ? await getAgent(env, agentId) : null;
        return go('ok', a ? `Dossier confié à ${a.name}. Ses prochaines tâches iront à cet agent.` : 'Le dossier n\'a plus d\'agent attitré.');
      }
    }
    return go('erreur', 'Action inconnue.');
  } catch (e: any) {
    return go('erreur', e?.message || 'Erreur.');
  }
};
