// Serves an uploaded file to its owner (the client) or to the admin.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one } from '../../../lib/db';

export const prerender = false;

export const GET: APIRoute = async ({ params, locals }) => {
  const env = getEnv(locals);
  const session = (locals as any).session;
  if (!session) return new Response('Non autorisé', { status: 401 });
  const file = await one<any>(env,
    'SELECT files.*, projects.client_id FROM files JOIN projects ON projects.id = files.project_id WHERE files.id = ?', params.id);
  if (!file || (session.role !== 'admin' && file.client_id !== session.client_id)) return new Response('Introuvable', { status: 404 });
  const obj = await env.FILES.get(file.key);
  if (!obj) return new Response('Introuvable', { status: 404 });
  return new Response(obj.body, {
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      // an SVG can carry scripts: it is only ever downloaded, never opened as a page (an <img> still shows it)
      'Content-Disposition': `${file.type === 'image/svg+xml' ? 'attachment' : 'inline'}; filename="${encodeURIComponent(file.name)}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
};
