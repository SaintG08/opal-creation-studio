// Sends a login code. One single login page for everybody: the founder's address (ADMIN_EMAIL)
// opens the admin space, a client's address opens their dashboard. Same answer whether the account exists or not.
import type { APIRoute } from 'astro';
import { getEnv, isDev } from '../../../lib/env';
import { one } from '../../../lib/db';
import { createCode, normalizeEmail, isEmail, isAdminEmail } from '../../../lib/auth';
import { mail, sendEmail } from '../../../lib/email';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const f = await request.formData();
  const email = normalizeEmail(String(f.get('email') || ''));
  if (!isEmail(email)) return redirect(`/login?erreur=${encodeURIComponent('Adresse e-mail invalide.')}`, 303);

  let code: string | null = null;
  if (isAdminEmail(env, email)) {
    code = await createCode(env, email, 'admin');
    if (code) { const m = mail.adminCode(env, code); await sendEmail(env, email, m.subject, m.html); }
  } else if (await one(env, 'SELECT id FROM clients WHERE email = ?', email)) {
    code = await createCode(env, email, 'client');
    if (code) { const m = mail.code(env, code); await sendEmail(env, email, m.subject, m.html); }
  }
  const dev = isDev(env) && code ? `&dev=${code}` : '';
  const suite = String(f.get('suite') || '').slice(0, 300);
  const next = suite ? `&suite=${encodeURIComponent(suite)}` : '';
  return redirect(`/login/verifier?email=${encodeURIComponent(email)}${dev}${next}`, 303);
};
