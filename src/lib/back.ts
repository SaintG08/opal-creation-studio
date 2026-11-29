// After an admin action, go back to the page the founder was on, with a short message.
export function backTo(request: Request, fallback = '/admin/validation') {
  const ref = request.headers.get('referer');
  if (!ref) return fallback;
  try {
    const u = new URL(ref);
    if (!u.pathname.startsWith('/admin')) return fallback;
    u.searchParams.delete('ok');
    u.searchParams.delete('erreur');
    return u.pathname + u.search;
  } catch {
    return fallback;
  }
}

export const withMsg = (path: string, key: 'ok' | 'erreur', msg: string) =>
  `${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(msg)}`;
