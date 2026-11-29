// Files sent by a client (photos, logo, PDF, short clips for the site) into Cloudflare R2.
// Clips are capped below the 100 MB request limit of Cloudflare.
import type { Env } from './env';
import { run, uid, now } from './db';

export const MAX_IMAGE = 10 * 1024 * 1024;
export const MAX_VIDEO = 95 * 1024 * 1024;
const IMAGE = /^(image\/(jpeg|png|webp|gif|svg\+xml|heic|heif)|application\/pdf)$/;
const VIDEO = /^video\/(mp4|quicktime|webm|x-m4v|3gpp)$/;
// some phones send videos without a type: trust the extension then
const VIDEO_EXT = /\.(mp4|mov|m4v|webm|3gp)$/i;

export const isVideo = (type: string, name = '') => VIDEO.test(type) || (!type && VIDEO_EXT.test(name));

/** Saves one uploaded file for the project. Returns its id, or the reason it was refused. */
export async function saveUpload(env: Env, projectId: string, file: File, tag = ''): Promise<{ id?: string; refused?: string }> {
  const video = isVideo(file.type, file.name);
  if (!video && !IMAGE.test(file.type)) return { refused: `${file.name} (format non accepté)` };
  if (file.size > (video ? MAX_VIDEO : MAX_IMAGE)) return { refused: `${file.name} (plus de ${video ? 95 : 10} Mo)` };
  const id = uid('f_');
  const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80);
  const key = `projects/${projectId}/${id}-${tag ? `${tag}-` : ''}${safe}`;
  const type = file.type || 'video/mp4';
  await env.FILES.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: type } });
  await run(env, 'INSERT INTO files (id, project_id, key, name, size, type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, projectId, key, file.name.slice(0, 160), file.size, type, now());
  return { id };
}
