// Access to Cloudflare bindings (D1 database, R2 files) and secrets (.dev.vars locally).
export interface Env {
  DB: any; // D1Database
  FILES: any; // R2Bucket
  DEV_MODE?: string;
  SITE_URL?: string;
  ADMIN_EMAIL?: string;
  SESSION_SECRET?: string;
  AGENT_TOKEN?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** link to the tutorial video sent with every delivered site (made once for all clients) */
  TUTORIAL_URL?: string;
  /** legal details printed on receipts once the company exists */
  COMPANY_NAME?: string;
  COMPANY_ADDRESS?: string;
  COMPANY_BCE?: string;
  COMPANY_VAT_NOTE?: string;
  /** Workers AI (binding "AI" in wrangler.jsonc): translation of the texts clients edit; absent locally */
  AI?: any;
  /** GitHub token (fine-grained, Contents read + Actions write on GITHUB_REPO) to start the publish-site workflow */
  GITHUB_DISPATCH_TOKEN?: string;
  /** « owner/repo » of the private repository that holds the workflow and the site kit */
  GITHUB_REPO?: string;
  /** optional free Google key: more PageSpeed measurements per day */
  PAGESPEED_KEY?: string;
}

export function getEnv(locals: any): Env {
  const env = locals?.runtime?.env;
  if (!env?.DB) throw new Error('Base de données indisponible (binding DB manquant).');
  return env as Env;
}

/** Test mode: codes shown on screen, simulated payments. Never enable in production. */
export const isDev = (env: Env) => env.DEV_MODE === '1';

export const siteUrl = (env: Env) => (env.SITE_URL || 'https://opalcreationstudio.com').replace(/\/$/, '');
