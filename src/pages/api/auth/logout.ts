import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { deleteSession, SESSION_COOKIE } from '../../../lib/auth';

export const prerender = false;

export const POST: APIRoute = async ({ locals, cookies, redirect }) => {
  const env = getEnv(locals);
  await deleteSession(env, cookies.get(SESSION_COOKIE)?.value);
  cookies.delete(SESSION_COOKIE, { path: '/' });
  return redirect('/', 303);
};
