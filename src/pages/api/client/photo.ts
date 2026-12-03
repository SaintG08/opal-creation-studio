// Photos of the client's site, for the editor (/dashboard/contenu).
// POST  files « photos » (jpeg, png or webp, 10 Mo each): kept with the client's files (Mon site), then stored
//       with the site's photos under « <name>-<4 letters>.<ext> », ready to be picked in the Photos section.
// GET   ?project=<id>&name=<photo> → the image (the client's own site only).
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one } from '../../../lib/db';
import { logEvent, subActive } from '../../../lib/workflow';
import { saveUpload } from '../../../lib/files';
import { sniffLogo } from '../../../lib/order';
import { photoKey, isPhotoName, listPhotos, PHOTO_MAX } from '../../../lib/siteContent';
import { sectionsFor } from '../../../lib/edits';
import { isPlan } from '../../../lib/pricing';

export const prerender = false;

const NB = ' ';
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_PHOTOS = 150;
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'photo';
const suffix = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => 'abcdefghijklmnopqrstuvwxyz'[b % 26]).join('');

async function project(env: any, locals: any, id: string) {
  const session = locals.session;
  if (session?.role !== 'client') return null;
  return one<any>(env, 'SELECT * FROM projects WHERE id = ? AND client_id = ?', id, session.client_id);
}

export const GET: APIRoute = async ({ locals, url }) => {
  const env = getEnv(locals);
  const p = await project(env, locals, url.searchParams.get('project') || '');
  const name = url.searchParams.get('name') || '';
  if (!p || !isPhotoName(name) || name === 'logo.svg') return new Response('Introuvable', { status: 404 });
  const obj = await env.FILES.get(photoKey(p.id, name));
  if (!obj) return new Response('Introuvable', { status: 404 });
  return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
};

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const f = await request.formData();
  const back = (kind: 'ok' | 'erreur', msg: string) => redirect(`/dashboard/contenu?${kind}=${encodeURIComponent(msg)}&s=photos#photos`, 303);
  const p = await project(env, locals, String(f.get('project') || ''));
  if (!p) return (locals as any).session?.role !== 'client' ? redirect('/login', 303) : back('erreur', 'Projet introuvable.');
  if (p.status !== 'livre' || !subActive(p.sub_status)) return back('erreur', 'Activez votre abonnement Tranquillité pour modifier vos photos.');
  if (!sectionsFor(isPlan(p.plan) ? p.plan : 'quartz').includes('photos')) return back('erreur', 'Les photos se changent avec la formule Opale ou Diamant.');

  let count = (await listPhotos(env, p.id)).length;
  const saved: string[] = [];
  const refused: string[] = [];
  for (const item of f.getAll('photos')) {
    if (typeof item === 'string' || !item.size) continue;
    const file = item as File;
    if (count >= MAX_PHOTOS) { refused.push(`${file.name} (${MAX_PHOTOS} photos maximum)`); continue; }
    if (file.size > PHOTO_MAX) { refused.push(`${file.name} (plus de 10${NB}Mo)`); continue; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffLogo(bytes);
    const ext = type ? EXT[type] : undefined;
    if (!ext) { refused.push(`${file.name} (JPEG, PNG ou WebP seulement)`); continue; }
    const name = `${slug(file.name.replace(/\.[^.]+$/, ''))}-${suffix()}.${ext}`;
    const kept = await saveUpload(env, p.id, new File([bytes], file.name, { type: type! }), 'photo');
    if (kept.refused) { refused.push(kept.refused); continue; }
    await env.FILES.put(photoKey(p.id, name), bytes, { httpMetadata: { contentType: type! } });
    saved.push(name);
    count++;
  }
  if (!saved.length && !refused.length) return back('erreur', 'Choisissez au moins une photo.');
  if (saved.length) await logEvent(env, p.id, 'client', `${saved.length} photo${saved.length > 1 ? 's' : ''} ajoutée${saved.length > 1 ? 's' : ''} pour le site`);
  const ok = `${saved.length} photo${saved.length > 1 ? 's' : ''} ajoutée${saved.length > 1 ? 's' : ''}${NB}: choisissez-la${saved.length > 1 ? 's' : ''} ci-dessous, puis envoyez.`;
  if (refused.length) return back(saved.length ? 'ok' : 'erreur', `${saved.length ? `${ok} ` : ''}Refusée${refused.length > 1 ? 's' : ''}${NB}: ${refused.join(', ')}`);
  return back('ok', ok);
};
