// Stripe tells us what happened: one-off payments (deposit, balance, corrections),
// subscription activation, monthly renewals, failed payments and cancellations.
// Events to enable on the webhook: checkout.session.completed, invoice.paid,
// invoice.payment_failed, customer.subscription.deleted.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one, run } from '../../../lib/db';
import { verifyStripeSignature } from '../../../lib/stripe';
import { paymentPaid, subscriptionRenewed, subscriptionFailed, subscriptionCancelled } from '../../../lib/workflow';

export const prerender = false;

async function projectOfSubscription(env: any, obj: any) {
  const meta = obj?.subscription_details?.metadata?.project_id || obj?.metadata?.project_id
    || obj?.lines?.data?.[0]?.metadata?.project_id;
  if (meta) return meta as string;
  const subId = typeof obj?.subscription === 'string' ? obj.subscription : obj?.id;
  const p = subId ? await one<any>(env, 'SELECT id FROM projects WHERE stripe_sub = ?', subId) : null;
  return p?.id as string | undefined;
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = getEnv(locals);
  const payload = await request.text();
  if (!(await verifyStripeSignature(env, payload, request.headers.get('stripe-signature')))) {
    return new Response('Signature invalide', { status: 400 });
  }
  const event = JSON.parse(payload);
  const o = event.data?.object;
  switch (event.type) {
    case 'checkout.session.completed': {
      const id = o?.metadata?.payment_id;
      if (id && o.payment_status === 'paid') {
        if (o.mode === 'subscription' && o.metadata?.project_id) {
          await run(env, 'UPDATE projects SET stripe_sub = ?, stripe_customer = ? WHERE id = ?', o.subscription || null, o.customer || null, o.metadata.project_id);
        }
        await paymentPaid(env, id, o.payment_intent || o.subscription || o.id);
      }
      break;
    }
    case 'invoice.paid': {
      // the first invoice is already counted by checkout.session.completed
      if (o?.billing_reason === 'subscription_cycle') {
        const pid = await projectOfSubscription(env, o);
        if (pid) await subscriptionRenewed(env, pid, o.amount_paid, o.id);
      }
      break;
    }
    case 'invoice.payment_failed': {
      const pid = await projectOfSubscription(env, o);
      if (pid) await subscriptionFailed(env, pid);
      break;
    }
    case 'customer.subscription.deleted': {
      const pid = await projectOfSubscription(env, o);
      if (pid) await subscriptionCancelled(env, pid);
      break;
    }
  }
  return new Response('ok');
};
