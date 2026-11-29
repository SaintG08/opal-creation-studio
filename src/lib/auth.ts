// Passwordless login: a 6-digit code sent by e-mail, then a session cookie.
import type { Env } from './env';
import { one, run, now } from './db';

export const SESSION_COOKIE = 'ocs_s';
const CODE_TTL = 10 * 60 * 1000; // 10 minutes
const RESEND_DELAY = 60 * 1000; // 1 code per minute
const MAX_ATTEMPTS = 5;
const SESSION_TTL = 30 * 24 * 3600 * 1000; // 30 days

export type Role = 'client' | 'admin';
export interface Session {
  token: string;
  role: Role;
  client_id: string | null;
  email: string;
  expires_at: number;
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('');

export function randomToken(bytes = 32) {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

async function hashCode(env: Env, email: string, role: string, code: string) {
  const data = new TextEncoder().encode(`${env.SESSION_SECRET || 'dev'}|${email}|${role}|${code}`);
  return hex(await crypto.subtle.digest('SHA-256', data));
}

export const normalizeEmail = (e: string) => (e || '').trim().toLowerCase();
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

/** Creates a new code. Returns null if a code was sent less than a minute ago. */
export async function createCode(env: Env, email: string, role: Role): Promise<string | null> {
  const existing = await one<any>(env, 'SELECT created_at FROM codes WHERE email = ? AND role = ?', email, role);
  if (existing && now() - existing.created_at < RESEND_DELAY) return null;
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  const code = String(n[0] % 1000000).padStart(6, '0');
  await run(
    env,
    `INSERT INTO codes (email, role, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, 0, ?)
     ON CONFLICT(email, role) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at,
     attempts = 0, created_at = excluded.created_at`,
    email, role, await hashCode(env, email, role, code), now() + CODE_TTL, now()
  );
  return code;
}

export async function verifyCode(env: Env, email: string, role: Role, code: string): Promise<'ok' | 'invalide' | 'expire' | 'bloque'> {
  const row = await one<any>(env, 'SELECT * FROM codes WHERE email = ? AND role = ?', email, role);
  if (!row) return 'expire';
  if (row.expires_at < now()) return 'expire';
  if (row.attempts >= MAX_ATTEMPTS) return 'bloque';
  const ok = row.code_hash === (await hashCode(env, email, role, (code || '').replace(/\D/g, '')));
  if (!ok) {
    await run(env, 'UPDATE codes SET attempts = attempts + 1 WHERE email = ? AND role = ?', email, role);
    return 'invalide';
  }
  await run(env, 'DELETE FROM codes WHERE email = ? AND role = ?', email, role);
  return 'ok';
}

export async function createSession(env: Env, role: Role, email: string, clientId: string | null) {
  const token = randomToken();
  await run(env, 'INSERT INTO sessions (token, role, client_id, email, expires_at) VALUES (?, ?, ?, ?, ?)',
    token, role, clientId, email, now() + SESSION_TTL);
  return token;
}

export async function getSession(env: Env, token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  const s = await one<Session>(env, 'SELECT * FROM sessions WHERE token = ?', token);
  if (!s || s.expires_at < now()) return null;
  return s;
}

export async function deleteSession(env: Env, token: string | undefined) {
  if (token) await run(env, 'DELETE FROM sessions WHERE token = ?', token);
}

export const cookieOptions = (secure: boolean) => ({
  httpOnly: true,
  secure,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_TTL / 1000,
});

export const isAdminEmail = (env: Env, email: string) =>
  !!env.ADMIN_EMAIL && normalizeEmail(env.ADMIN_EMAIL) === normalizeEmail(email);
