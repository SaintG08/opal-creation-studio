/** Only http(s) links may be stored as previews or delivered sites (never javascript: or data:). */
export function safeUrl(v: unknown): string | null {
  try {
    const u = new URL(String(v || '').trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Where to go after login (?suite=): only a path inside the space the person is allowed into.
 * Rejects absolute URLs, protocol-relative "//", backslashes and anything outside /admin or /dashboard.
 */
export function safeSuite(raw: unknown, role: 'admin' | 'client'): string | null {
  const s = String(raw || '').trim();
  if (!s.startsWith('/') || s.startsWith('//') || s.includes('\\') || /[\u0000-\u001f]/.test(s)) return null;
  const base = role === 'admin' ? '/admin' : '/dashboard';
  const path = s.split(/[?#]/)[0];
  return path === base || path.startsWith(`${base}/`) ? s.slice(0, 300) : null;
}
