// Turns the original photos (assets-src/) into light WebP files for the site (public/img/):
// <name>.webp (max 1600 px wide) and <name>-sm.webp (max 640 px) for cards and thumbnails.
// Run again after adding photos:  node scripts/optimize-images.mjs
import sharp from 'sharp';
import { readdir, mkdir, stat } from 'node:fs/promises';
import { join, relative, dirname, extname, basename } from 'node:path';

const SRC = 'assets-src';
const OUT = 'public/img';

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (/\.(jpe?g|png)$/i.test(e.name)) yield p;
  }
}

let before = 0, after = 0;
for await (const file of walk(SRC)) {
  const rel = relative(SRC, file);
  const base = join(OUT, dirname(rel), basename(rel, extname(rel)));
  await mkdir(dirname(base), { recursive: true });
  const full = rel.startsWith('realisations');
  // full-page captures are shown narrow: 900 px is enough
  await sharp(file).resize({ width: full ? 900 : 1600, withoutEnlargement: true }).webp({ quality: 72, effort: 6 }).toFile(`${base}.webp`);
  await sharp(file).resize({ width: 640, withoutEnlargement: true }).webp({ quality: 68, effort: 6 }).toFile(`${base}-sm.webp`);
  const a = (await stat(file)).size, b = (await stat(`${base}.webp`)).size;
  before += a; after += b;
  console.log(`${rel}: ${Math.round(a / 1024)} Ko -> ${Math.round(b / 1024)} Ko`);
}
console.log(`Total: ${Math.round(before / 1024)} Ko -> ${Math.round(after / 1024)} Ko`);
