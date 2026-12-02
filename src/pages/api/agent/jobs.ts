// Agent API: the work waiting for the calling agent.
// Auth: "Authorization: Bearer <token>", the agent's own token (created in /admin/agents) or the shared
// AGENT_TOKEN (historical agent, sees every job). A named agent sees the jobs given to it, and the jobs
// nobody has yet that match its kinds of work. Optional ?kind=apercu|final|livraison|modification.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { parseList, parseObj } from '../../../lib/db';
import { authenticateAgent } from '../../../lib/agentAuth';
import { listAgentJobs } from '../../../lib/workflow';
import { AGENT_KINDS } from '../../../lib/agents';
import { parseLayout, splitColors } from '../../../lib/order';
import { qualityFor } from '../../../lib/quality';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals, url }) => {
  const env = getEnv(locals);
  const agent = await authenticateAgent(env, request);
  if (!agent) return Response.json({ error: 'non autorisé' }, { status: 401 });
  const kind = url.searchParams.get('kind');
  if (kind && !(AGENT_KINDS as readonly string[]).includes(kind)) {
    return Response.json({ error: `type inconnu (${AGENT_KINDS.join(', ')})` }, { status: 400 });
  }
  const rows = await listAgentJobs(env, agent, kind);
  return Response.json({
    agent: { id: agent.agentId, name: agent.name, role: agent.role, kinds: agent.kinds ?? [...AGENT_KINDS], shared: agent.legacy },
    jobs: rows.map((r) => {
      const colors = splitColors(r.colors);
      return {
        id: r.id, kind: r.kind, status: r.status, title: r.title, summary: r.summary, agent: r.agent,
        // who has the job: this agent, or nobody yet ("start" gives it to the caller)
        assigned_to: r.agent_id ? { id: r.agent_id, name: r.agent_name || null, me: r.agent_id === agent.agentId } : null,
        instructions: parseObj(r.payload),
        // the performance standard every site must meet before it reaches the founder
        quality: ['apercu', 'final', 'livraison', 'modification'].includes(r.kind) ? qualityFor(r.plan) : undefined,
        // how to build the site: the client-site kit (docs/fabrication-sites.md)
        factory: r.kind === 'final' ? { init: `npm run site -- init ${r.id}`, guide: 'docs/fabrication-sites.md' } : undefined,
        project: r.project_id && {
          id: r.project_id, plan: r.plan, theme: r.theme, colors: r.colors,
          accent: colors.accent, accent2: r.accent2 || null, colors_note: colors.note,
          layout: parseLayout(r.layout, r.theme),
          logo: r.logo_file_id ? { id: r.logo_file_id, url: `${url.origin}/api/agent/files/${r.logo_file_id}` } : null,
          pages: parseList(r.pages), features: parseList(r.features), languages: parseList(r.languages),
          objective: r.objective, sector: r.sector, domain: r.domain, inspiration: r.inspiration,
          preview_url: r.preview_url, final_url: r.final_url,
          client: { name: r.client_name, company: r.client_company, language: r.client_lang },
        },
      };
    }),
  });
};
