// Après `astro build` : Cloudflare refuse un _routes.json où une règle en « /* »
// recouvre une autre règle (ex. « /realisations/* » et « /realisations/x/404.html »).
// L'adaptateur ajoute nos exclusions sans retirer les fichiers qu'elles couvrent : on les retire ici.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../dist/_routes.json', import.meta.url);
const routes = JSON.parse(readFileSync(file, 'utf8'));

function prune(list) {
  const splats = list.filter((r) => r.endsWith('/*')).map((r) => r.slice(0, -1));
  const kept = list.filter((r, i) => list.indexOf(r) === i && !splats.some((s) => r !== `${s}*` && r.startsWith(s)));
  return kept;
}

const before = routes.include.length + routes.exclude.length;
routes.include = prune(routes.include);
routes.exclude = prune(routes.exclude);
writeFileSync(file, JSON.stringify(routes, null, 2));
console.log(`_routes.json : ${before} → ${routes.include.length + routes.exclude.length} règles`);
