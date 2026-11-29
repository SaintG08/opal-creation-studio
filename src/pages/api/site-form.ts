// Contact form of the CLIENTS' websites (built with client-kit/). The form posts here from the client's domain;
// the message is kept in the database and e-mailed to the client, with "reply" going straight to the visitor.
// Only accepted from the addresses known for that project (domain, preview, final and live links).
import type { APIRoute } from 'astro';
import { getEnv, isDev } from '../../lib/env';
import { one, now } from '../../lib/db';
import { isEmail, normalizeEmail } from '../../lib/auth';
import { mail, sendEmail } from '../../lib/email';
import { addMessage } from '../../lib/workflow';

export const prerender = false;

const host = (u?: string | null) => {
  if (!u) return '';
  try { return new URL(/^https?:\/\//.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, ''); } catch { return ''; }
};
const text = (s: string, status = 400) => new Response(s, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

export const POST: APIRoute = async ({ request, locals }) => {
  const env = getEnv(locals);
  let f: FormData;
  try { f = await request.formData(); } catch { return text('Formulaire illisible.'); }
  const get = (k: string, max: number) => String(f.get(k) || '').trim().slice(0, max);

  const project = await one<any>(env,
    'SELECT projects.*, clients.email AS client_email FROM projects JOIN clients ON clients.id = projects.client_id WHERE projects.id = ?', get('site', 60));
  if (!project) return text('Site inconnu.', 404);

  // where the visitor comes from
  const origin = request.headers.get('origin') || request.headers.get('referer') || '';
  let from: URL | null = null;
  try { from = new URL(origin); } catch { /* no origin */ }
  const allowed = new Set([project.domain, project.preview_url, project.final_url, project.live_url].map(host).filter(Boolean));
  const local = isDev(env) && from && ['localhost', '127.0.0.1'].includes(from.hostname);
  if (!from || (!local && !allowed.has(from.hostname.replace(/^www\./, '')))) return text('Origine refusée.', 403);

  const back = get('back', 200);
  const thanks = `${from.origin}${back.startsWith('/') && !back.startsWith('//') ? back : '/'}`;
  if (get('website', 200)) return Response.redirect(thanks, 303); // robots fill the hidden box

  const name = get('name', 120);
  const email = normalizeEmail(get('email', 160));
  const message = get('message', 3000);
  if (!name || !isEmail(email) || message.length < 2) return text('Merci d\'indiquer votre nom, votre e-mail et votre message.');

  // at most 20 messages per hour per site (protection against floods)
  const recent = await one<any>(env, "SELECT COUNT(*) AS n FROM messages WHERE project_id = ? AND category = 'site' AND created_at > ?", project.id, now() - 3600000);
  if ((recent?.n || 0) >= 20) return text('Trop de messages pour l\'instant, réessayez dans une heure.', 429);

  const phone = get('phone', 40);
  await addMessage(env, {
    category: 'site', project_id: project.id, client_id: project.client_id, tier: project.plan, name, email,
    subject: `Message reçu sur le site (${get('lang', 5) || 'fr'})`, body: `${message}${phone ? `\n\nTéléphone : ${phone}` : ''}`,
  });
  const m = mail.siteMessage(env, { name, email, phone, message, page: from.origin });
  await sendEmail(env, project.client_email, m.subject, m.html, email);
  return Response.redirect(thanks, 303);
};
