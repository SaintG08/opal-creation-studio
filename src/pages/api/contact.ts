// Contact form of the public site (questions) and subscriber form (/modification):
// stored in the admin "Messages", with an acknowledgement e-mail.
import type { APIRoute } from 'astro';
import { getEnv } from '../../lib/env';
import { one } from '../../lib/db';
import { isEmail, normalizeEmail } from '../../lib/auth';
import { mail, sendEmail } from '../../lib/email';
import { addMessage } from '../../lib/workflow';

export const prerender = false;

const LABEL: Record<string, string> = {
  name: 'Nom', company: 'Entreprise', email: 'E-mail', phone: 'Téléphone', sector: 'Métier', current_site: 'Site actuel',
  plan: 'Formule', deadline: 'Délai', goal: 'Message', inspiration: 'Inspiration', page: 'Page', message: 'Message',
};

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const f = await request.formData();
  if (f.get('botcheck')) return redirect('/merci', 303); // robots fill the hidden box
  const email = normalizeEmail(String(f.get('email') || ''));
  const name = String(f.get('name') || '').trim().slice(0, 120);
  if (!isEmail(email) || !name) return redirect('/#contact', 303);

  const langs: string[] = [];
  const lines: string[] = [];
  for (const [k, v] of f.entries()) {
    const val = String(v).trim().slice(0, 2000);
    if (!val || ['botcheck', 'subject', 'email', 'name'].includes(k)) continue;
    if (k.startsWith('language_')) { langs.push(k.slice(9).replace(/_/g, ' ')); continue; }
    lines.push(`${LABEL[k] || k} : ${val}`);
  }
  if (langs.length) lines.push(`Langues : ${langs.join(', ')}`);

  const subject = String(f.get('subject') || 'Message du site').slice(0, 150);
  const client = await one<any>(env, 'SELECT * FROM clients WHERE email = ?', email);
  const project = client ? await one<any>(env, "SELECT * FROM projects WHERE client_id = ? AND status != 'brouillon' ORDER BY created_at DESC", client.id) : null;
  await addMessage(env, {
    category: /modification/i.test(subject) ? 'demande' : 'question',
    subject: `${subject} — ${String(f.get('company') || name).slice(0, 80)}`,
    body: lines.join('\n'), name, email, client_id: client?.id, project_id: project?.id, tier: project?.plan || 'prospect',
  });
  const m = mail.contactAck(env, name);
  await sendEmail(env, email, m.subject, m.html);
  return redirect('/merci', 303);
};
