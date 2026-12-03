// Stripe payments through the REST API (no SDK needed on Cloudflare).
import type { Env } from './env';

export const stripeEnabled = (env: Env) => !!env.STRIPE_SECRET_KEY;

export async function createCheckout(env: Env, o: {
  amount: number; label: string; paymentId: string; email: string; successUrl: string; cancelUrl: string;
}): Promise<string> {
  const body = new URLSearchParams({
    mode: 'payment',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(o.amount),
    'line_items[0][price_data][product_data][name]': o.label,
    'line_items[0][quantity]': '1',
    customer_email: o.email,
    success_url: o.successUrl,
    cancel_url: o.cancelUrl,
    'metadata[payment_id]': o.paymentId,
    'payment_intent_data[metadata][payment_id]': o.paymentId,
  });
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data: any = await r.json();
  if (!r.ok || !data.url) throw new Error(data?.error?.message || 'Paiement indisponible');
  return data.url;
}

export type Interval = 'month' | 'year';

/** Subscription: the first period (month or year) is paid now, then Stripe charges each period by itself. */
export async function createSubscriptionCheckout(env: Env, o: {
  amount: number; label: string; paymentId: string; projectId: string; email: string; successUrl: string; cancelUrl: string;
  interval: Interval;
}): Promise<string> {
  const body = new URLSearchParams({
    mode: 'subscription',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(o.amount),
    'line_items[0][price_data][recurring][interval]': o.interval,
    'line_items[0][price_data][product_data][name]': o.label,
    'line_items[0][quantity]': '1',
    customer_email: o.email,
    success_url: o.successUrl,
    cancel_url: o.cancelUrl,
    'metadata[payment_id]': o.paymentId,
    'metadata[project_id]': o.projectId,
    'subscription_data[metadata][project_id]': o.projectId,
  });
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data: any = await r.json();
  if (!r.ok || !data.url) throw new Error(data?.error?.message || 'Abonnement indisponible');
  return data.url;
}

export interface SubscriptionChange {
  /** true when no Stripe key is set (test mode): nothing was sent to Stripe */
  simulated: boolean;
  /** end of the period already paid (epoch ms), when Stripe gives it */
  endsAt: number | null;
}

const SUB_ID = /^sub_[A-Za-z0-9]{6,}$/;

async function subscriptionRequest(env: Env, subId: string, method: 'POST' | 'DELETE', body?: URLSearchParams): Promise<SubscriptionChange> {
  if (!stripeEnabled(env)) return { simulated: true, endsAt: null };
  if (!SUB_ID.test(subId)) throw new Error('Abonnement Stripe introuvable.');
  const r = await fetch(`https://api.stripe.com/v1/subscriptions/${subId}`, {
    method,
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || 'Stripe ne répond pas, réessayez dans un instant.');
  // recent API versions moved the period to the subscription items; cancel_at is set once the end is planned
  const end = data.cancel_at ?? data.current_period_end ?? data.items?.data?.[0]?.current_period_end ?? data.ended_at ?? null;
  return { simulated: false, endsAt: typeof end === 'number' ? end * 1000 : null };
}

/**
 * Moves a running subscription to a new price or period (an upgrade, monthly to yearly). Stripe prorates the
 * difference on the next invoice. Test mode (no key): nothing is sent.
 */
export async function updateSubscriptionPrice(env: Env, subId: string, o: { amount: number; interval: Interval; label: string }): Promise<void> {
  if (!stripeEnabled(env)) return;
  if (!SUB_ID.test(subId)) throw new Error('Abonnement Stripe introuvable.');
  const headers = { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' };
  const cur = await fetch(`https://api.stripe.com/v1/subscriptions/${subId}`, { headers });
  const sub: any = await cur.json().catch(() => ({}));
  const itemId = sub?.items?.data?.[0]?.id;
  if (!cur.ok || !itemId) throw new Error(sub?.error?.message || 'Abonnement Stripe introuvable.');
  const product = sub.items.data[0].price?.product;
  const body = new URLSearchParams({
    'items[0][id]': itemId,
    'items[0][price_data][currency]': 'eur',
    'items[0][price_data][unit_amount]': String(o.amount),
    'items[0][price_data][recurring][interval]': o.interval,
    proration_behavior: 'create_prorations',
  });
  // price_data needs a product: keep the subscription's own one
  if (typeof product === 'string') body.set('items[0][price_data][product]', product);
  else throw new Error('Produit Stripe introuvable pour cet abonnement.');
  const r = await fetch(`https://api.stripe.com/v1/subscriptions/${subId}`, { method: 'POST', headers, body });
  const data: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || 'Stripe ne répond pas, réessayez dans un instant.');
}

/** Stops a subscription at the end of the period already paid: the client keeps the service until then. */
export const cancelSubscriptionAtPeriodEnd = (env: Env, subId: string) =>
  subscriptionRequest(env, subId, 'POST', new URLSearchParams({ cancel_at_period_end: 'true' }));

/** Withdraws a planned cancellation: the subscription renews as before. */
export const resumeSubscription = (env: Env, subId: string) =>
  subscriptionRequest(env, subId, 'POST', new URLSearchParams({ cancel_at_period_end: 'false' }));

/** Stops a subscription now (used when its payment failed: there is no paid period left to finish). */
export const cancelSubscriptionNow = (env: Env, subId: string) => subscriptionRequest(env, subId, 'DELETE');

/** Checks the Stripe-Signature header (HMAC SHA-256, 5-minute tolerance). */
export async function verifyStripeSignature(env: Env, payload: string, header: string | null): Promise<boolean> {
  if (!env.STRIPE_WEBHOOK_SECRET || !header) return false;
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=') as [string, string]));
  const t = parts['t'];
  const sigs = header.split(',').filter((kv) => kv.startsWith('v1=')).map((kv) => kv.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`));
  const expected = Array.from(new Uint8Array(mac), (x) => x.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => s.length === expected.length && timingSafeEqual(s, expected));
}

function timingSafeEqual(a: string, b: string) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
