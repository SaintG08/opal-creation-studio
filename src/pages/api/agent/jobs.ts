// Agent API — list of work waiting for the AI agents.
// Auth: header "Authorization: Bearer <AGENT_TOKEN>".
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { all, parseList, parseObj } from '../../../lib/db';
import { agentAuthorized } from '../../../lib/agentAuth';
import { qualityFor } from '../../../lib/quality';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals, url }) => {
  const env = getEnv(locals);
  if (!agentAuthorized(env, request)) return Response.json({ error: 'non autorisé' }, { status: 401 });
  const kind = url.searchParams.get('kind');
  const rows = await all<any>(env,
    `SELECT tasks.*, projects.plan, projects.theme, projects.colors, projects.pages, projects.features, projects.languages,
            projects.objective, projects.sector, projects.domain, projects.preview_url, projects.final_url, projects.inspiration,
            clients.name AS client_name, clients.company AS client_company, clients.lang AS client_lang
     FROM tasks LEFT JOIN projects ON projects.id = tasks.project_id LEFT JOIN clients ON clients.id = projects.client_id
     WHERE tasks.stage = 'agents' ${kind ? 'AND tasks.kind = ?' : ''} ORDER BY tasks.created_at`, ...(kind ? [kind] : []));
  return Response.json({
    jobs: rows.map((r) => ({
      id: r.id, kind: r.kind, status: r.status, title: r.title, summary: r.summary, agent: r.agent,
      instructions: parseObj(r.payload),
      // the performance standard every site must meet before it reaches the founder
      quality: ['apercu', 'final', 'livraison', 'modification'].includes(r.kind) ? qualityFor(r.plan) : undefined,
      // how to build the site: the client-site kit (docs/fabrication-sites.md)
      factory: r.kind === 'final' ? { init: `npm run site -- init ${r.id}`, guide: 'docs/fabrication-sites.md' } : undefined,
      project: r.project_id && {
        id: r.project_id, plan: r.plan, theme: r.theme, colors: r.colors, pages: parseList(r.pages), features: parseList(r.features),
        languages: parseList(r.languages), objective: r.objective, sector: r.sector, domain: r.domain, inspiration: r.inspiration,
        preview_url: r.preview_url, final_url: r.final_url,
        client: { name: r.client_name, company: r.client_company, language: r.client_lang },
      },
    })),
  });
};
