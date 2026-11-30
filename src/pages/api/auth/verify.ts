// Checks the code and opens the session: admin space for ADMIN_EMAIL, dashboard for a client.
// A client's first confirmation turns their draft order into a real request.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one, run } from '../../../lib/db';
import { verifyCode, createSession, normalizeEmail, isAdminEmail, SESSION_COOKIE, cookieOptions } from '../../../lib/auth';
import { startDraftProjects } from '../../../lib/workflow';
import { safeSuite } from '../../../lib/urls';

export const prerender = false;

const MESSAGES = {
  invalide: 'Code incorrect. Vérifiez et réessayez.',
  expire: 'Ce code a expiré. Demandez-en un nouveau.',
  bloque: 'Trop d\'essais. Demandez un nouveau code.',
};

export const POST: APIRoute = async ({ request, locals, redirect, cookies, url }) => {
  const env = getEnv(locals);
  const f = await request.formData();
  const email = normalizeEmail(String(f.get('email') || ''));
  const role = isAdminEmail(env, email) ? 'admin' : 'client';
  const result = await verifyCode(env, email, role, String(f.get('code') || ''));
  if (result !== 'ok') {
    return redirect(`/login/verifier?email=${encodeURIComponent(email)}&erreur=${encodeURIComponent(MESSAGES[result])}`, 303);
  }
  const secure = url.protocol === 'https:';
  if (role === 'admin') {
    cookies.set(SESSION_COOKIE, await createSession(env, 'admin', email, null), cookieOptions(secure));
    return redirect(safeSuite(f.get('suite'), 'admin') || '/admin', 303);
  }
  const client = await one<any>(env, 'SELECT * FROM clients WHERE email = ?', email);
  if (!client) return redirect('/login', 303);
  if (!client.verified) await run(env, 'UPDATE clients SET verified = 1 WHERE id = ?', client.id);
  await startDraftProjects(env, client);
  cookies.set(SESSION_COOKIE, await createSession(env, 'client', email, client.id), cookieOptions(secure));
  return redirect(f.get('nouveau') ? '/dashboard?bienvenue=1' : safeSuite(f.get('suite'), 'client') || '/dashboard', 303);
};
