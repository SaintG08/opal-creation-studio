// Order form (/commander): creates the client (unconfirmed) and a draft project, then sends the confirmation code.
// The form is multipart (optional logo). Every answer is checked by src/lib/order.ts, the same rules the page applies
// step by step. The site price is recomputed from pricing.ts; the Tranquillité option is only noted (it starts at launch).
import type { APIRoute } from 'astro';
import { getEnv, isDev } from '../../../lib/env';
import { one, run, uid, now } from '../../../lib/db';
import { createCode } from '../../../lib/auth';
import { mail, sendEmail } from '../../../lib/email';
import { validateOrder, orderColumns, clientColumns, inspectLogo, LOGO_MAX_BYTES } from '../../../lib/order';

export const prerender = false;

// the logo (2 MB) plus the text answers; anything bigger is not a real order
const MAX_BODY = LOGO_MAX_BYTES + 512 * 1024;

export const POST: APIRoute = async ({ request, locals, redirect, url }) => {
  // forms may only be posted from this site (the middleware checks it too)
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return new Response('Origine refusée.', { status: 403 });

  const env = getEnv(locals);
  // the page reopens the step of the first problem (?etape=) and restores the answers kept in the browser
  const back = (msg: string, step?: number) =>
    redirect(`/commander?erreur=${encodeURIComponent(msg)}${step ? `&etape=${step}` : ''}`, 303);

  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return back('Logo : 2 Mo maximum.', 5);
  let f: FormData;
  try {
    f = await request.formData();
  } catch {
    return back('Le formulaire n\'a pas pu être lu. Merci de réessayer.');
  }

  if (String(f.get('website') ?? '').trim()) return redirect('/merci', 303); // honeypot: bots fill hidden fields

  // the colour pickers only count when the client chose "Mes couleurs"; otherwise the theme keeps its own
  if (f.get('palette') !== 'custom') {
    f.delete('accent');
    f.delete('accent2');
  }

  const result = validateOrder(f);
  if ('errors' in result) {
    const first = result.errors[0];
    return back(first.message, first.step);
  }
  const d = result.data;

  // the logo's real bytes are checked before anything is written
  let logo: { file: File; type: string; ext: string } | null = null;
  if (d.logo) {
    const file = f.get('logo');
    if (!(file instanceof File)) return back('Logo : le fichier n\'a pas pu être lu.', 5);
    const check = await inspectLogo(file);
    if (!check.ok) return back('error' in check ? check.error : 'Logo : fichier refusé.', 5);
    logo = { file, type: check.type, ext: check.ext };
  }

  const c = clientColumns(d);
  let client = await one<any>(env, 'SELECT * FROM clients WHERE email = ?', c.email);
  if (!client) {
    client = { id: uid('c_') };
    await run(env, 'INSERT INTO clients (id, email, name, company, phone, lang, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
      client.id, c.email, c.name, c.company, c.phone, c.lang, now());
  }

  const projectId = uid('pr_');
  const at = now();

  // the logo goes to R2 first; if storage fails, the order is still saved, without the logo
  let logoId: string | null = null;
  if (logo) {
    const id = uid('f_');
    const key = `projects/${projectId}/${id}-logo.${logo.ext}`;
    try {
      await env.FILES.put(key, await logo.file.arrayBuffer(), {
        httpMetadata: { contentType: logo.type, contentDisposition: `attachment; filename="logo.${logo.ext}"` },
      });
      // files.type keeps the real MIME type (the file routes serve the file with it);
      // projects.logo_file_id is what marks this file as the logo
      await run(env, 'INSERT INTO files (id, project_id, key, name, size, type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id, projectId, key, (d.logo?.name || `logo.${logo.ext}`).slice(-160), logo.file.size, logo.type, at);
      logoId = id;
    } catch {
      logoId = null;
    }
  }

  const cols: Record<string, unknown> = {
    id: projectId,
    client_id: client.id,
    ...orderColumns(d),
    logo_file_id: logoId,
    status: 'brouillon',
    discount: 0,
    created_at: at,
    updated_at: at,
  };
  const names = Object.keys(cols);
  await run(env, `INSERT INTO projects (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, ...names.map((k) => cols[k]));

  const code = await createCode(env, c.email, 'client');
  if (code) {
    const m = mail.code(env, code);
    await sendEmail(env, c.email, m.subject, m.html);
  }
  const dev = isDev(env) && code ? `&dev=${code}` : '';
  return redirect(`/login/verifier?email=${encodeURIComponent(c.email)}&nouveau=1${dev}`, 303);
};
