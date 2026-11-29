// Runs before every dashboard, admin and API request:
// prepares the database, loads the session, blocks cross-site form posts and protects private pages.
import { defineMiddleware } from 'astro:middleware';
import { ensureSchema } from './lib/db';
import { getSession, SESSION_COOKIE } from './lib/auth';

const DYNAMIC = ['/dashboard', '/admin', '/api', '/login', '/apercu', '/recu', '/commander'];

export const onRequest = defineMiddleware(async (ctx, next) => {
  const path = ctx.url.pathname.replace(/\/+$/, '') || '/';
  if (!DYNAMIC.some((d) => path === d || path.startsWith(`${d}/`))) return next();

  const env = (ctx.locals as any).runtime?.env;
  if (!env?.DB) return new Response('Base de données indisponible.', { status: 503 });
  await ensureSchema(env);

  // forms may only be posted from this site (protection against cross-site requests);
  // Stripe, the agents and the clients' websites (/api/site-form, which checks the address itself) are the exceptions
  const external = path.startsWith('/api/stripe') || path.startsWith('/api/agent') || path === '/api/site-form';
  if (ctx.request.method !== 'GET' && !external) {
    const origin = ctx.request.headers.get('origin');
    if (origin && origin !== ctx.url.origin) return new Response('Origine refusée.', { status: 403 });
  }

  const session = await getSession(env, ctx.cookies.get(SESSION_COOKIE)?.value);
  (ctx.locals as any).session = session;

  const next_ = encodeURIComponent(ctx.url.pathname);
  if ((path === '/dashboard' || path.startsWith('/dashboard/')) && session?.role !== 'client') {
    return ctx.redirect(session?.role === 'admin' ? '/admin' : `/login?suite=${next_}`);
  }
  if ((path === '/admin' || path.startsWith('/admin/')) && session?.role !== 'admin') return ctx.redirect(`/login?suite=${next_}`);
  if (path === '/login' && session) return ctx.redirect(session.role === 'admin' ? '/admin' : '/dashboard');

  const res = await next();
  if (['/dashboard', '/admin', '/apercu', '/recu', '/login'].some((d) => path === d || path.startsWith(`${d}/`))) {
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex');
  }
  return res;
});
