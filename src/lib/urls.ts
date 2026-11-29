/** Only http(s) links may be stored as previews or delivered sites (never javascript: or data:). */
export function safeUrl(v: unknown): string | null {
  try {
    const u = new URL(String(v || '').trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}
