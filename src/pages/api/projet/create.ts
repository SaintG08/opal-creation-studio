// Order form (/commander): creates the client (unconfirmed) and a draft project, then sends the confirmation code.
// The site price is recomputed here; the Tranquillité option is only noted (it starts at launch).
import type { APIRoute } from 'astro';
import { getEnv, isDev } from '../../../lib/env';
import { one, run, uid, now } from '../../../lib/db';
import { createCode, normalizeEmail, isEmail } from '../../../lib/auth';
import { mail, sendEmail } from '../../../lib/email';
import { PLANS, isPlan, THEMES, PAGE_OPTIONS, FEATURE_OPTIONS, LANG_OPTIONS, sitePrice, SUBSCRIPTION } from '../../../lib/pricing';

export const prerender = false;

const clean = (v: FormDataEntryValue | null, max = 600) => String(v ?? '').trim().slice(0, max);
const pick = (vals: FormDataEntryValue[], allowed: string[]) => vals.map(String).filter((v) => allowed.includes(v));

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const f = await request.formData();
  const back = (msg: string) => redirect(`/commander?erreur=${encodeURIComponent(msg)}`, 303);

  if (clean(f.get('website'))) return redirect('/merci', 303); // honeypot: bots fill hidden fields

  const email = normalizeEmail(clean(f.get('email'), 200));
  const name = clean(f.get('name'), 120);
  const plan = clean(f.get('plan'), 20);
  const theme = clean(f.get('theme'), 20);
  if (!isEmail(email)) return back('Adresse e-mail invalide.');
  if (!name) return back('Indiquez votre nom.');
  if (!isPlan(plan)) return back('Choisissez un pack.');
  if (!THEMES.some((t) => t.id === theme)) return back('Choisissez un style.');
  if (!clean(f.get('sector'), 160)) return back('Indiquez votre métier et votre commune.');
  if (!f.get('consent')) return back('Merci d\'accepter la politique de confidentialité.');

  const pages = pick(f.getAll('pages'), PAGE_OPTIONS);
  const features = pick(f.getAll('features'), FEATURE_OPTIONS);
  const languages = pick(f.getAll('languages'), LANG_OPTIONS);
  if (!pages.length) return back('Choisissez au moins une page.');
  if (pages.length > PLANS[plan].maxPages) return back(`Le pack ${PLANS[plan].name} comprend ${PLANS[plan].maxPages} pages au maximum.`);
  if (!languages.length) return back('Choisissez au moins une langue.');
  const exchange = LANG_OPTIONS.includes(clean(f.get('lang'))) ? clean(f.get('lang')) : 'Français';
  const subWanted = f.get('tranquillite') ? 1 : 0;

  let client = await one<any>(env, 'SELECT * FROM clients WHERE email = ?', email);
  if (!client) {
    client = { id: uid('c_') };
    await run(env, 'INSERT INTO clients (id, email, name, company, phone, lang, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
      client.id, email, name, clean(f.get('company'), 160), clean(f.get('phone'), 40), exchange, now());
  }

  await run(env,
    `INSERT INTO projects (id, client_id, plan, theme, colors, pages, features, languages, objective, deadline, domain, sector,
      current_site, inspiration, status, site_price, monthly_price, discount, sub_wanted, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'brouillon', ?, ?, 0, ?, ?, ?)`,
    uid('pr_'), client.id, plan, theme, clean(f.get('colors'), 200), JSON.stringify(pages), JSON.stringify(features),
    JSON.stringify(languages), clean(f.get('objective'), 1500), clean(f.get('deadline'), 80), clean(f.get('domain'), 120),
    clean(f.get('sector'), 160), clean(f.get('current_site'), 200), clean(f.get('inspiration'), 400),
    sitePrice(plan), subWanted ? SUBSCRIPTION.monthly : 0, subWanted, now(), now());

  const code = await createCode(env, email, 'client');
  if (code) {
    const m = mail.code(env, code);
    await sendEmail(env, email, m.subject, m.html);
  }
  const dev = isDev(env) && code ? `&dev=${code}` : '';
  return redirect(`/login/verifier?email=${encodeURIComponent(email)}&nouveau=1${dev}`, 303);
};
