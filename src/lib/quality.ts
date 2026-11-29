// Quality and performance standard of every client site, whatever the plan.
// Sent to the agents with each job (API) and checked before the founder validates.
// Diamant adds effects (3D, animations) but must stay as fast: effects load after the content
// and switch themselves off on weak devices.

export const QUALITY_RULES = [
  'Score PageSpeed mobile ≥ 90 (performance, accessibilité, bonnes pratiques, SEO).',
  'LCP (plus grand élément affiché) < 2,5 s sur mobile 4G ; CLS (décalages) < 0,1 ; INP (réaction au clic) < 200 ms.',
  'Images en WebP ou AVIF, en 2 tailles (640 px et 1600 px) avec srcset, largeur et hauteur indiquées, chargement différé sous la ligne de flottaison.',
  'Image principale (héros) avec fetchpriority="high", jamais en chargement différé.',
  '2 polices au maximum, hébergées sur le site (pas de Google Fonts externe), en WOFF2, avec font-display: swap.',
  'Animations uniquement sur transform et opacity ; jamais de background-position ni de flou animé ; arrêt si « réduire les animations » est activé.',
  'Aucune bibliothèque lourde pour une seule fonction ; aucun script tiers bloquant (réservation, cartes, vidéos intégrées : chargées au clic).',
  'Site statique (Astro) hébergé sur Cloudflare Pages, avec cache long pour les fichiers versionnés.',
  'Testé sur iPhone Safari, Android Chrome, Firefox et Edge ordinateur ; aucun défilement horizontal à 360 px.',
  'Formulaires et liens testés dans toutes les langues ; aucune erreur dans la console.',
  'Traductions : faites à partir des textes validés par le client, puis relues par une seconde passe automatique (sens, termes du métier, prix, horaires, noms propres) ; aucune langue livrée sans cette relecture.',
];

const BUDGET: Record<string, { pageKB: number; jsKB: number; effects: string }> = {
  quartz: { pageKB: 900, jsKB: 60, effects: 'Aucune animation décorative : design soigné et statique.' },
  opale: { pageKB: 1200, jsKB: 90, effects: 'Animations douces (apparition au défilement, survols) en CSS, plus le petit script du kit (≈ 4 Ko : galerie plein écran, carte et agenda chargés au clic). Contenu visible même sans script.' },
  diamant: {
    pageKB: 1800, jsKB: 650,
    effects: '3D et effets spectaculaires chargés après le contenu (au repos du navigateur), uniquement si WebGL est disponible, mis en pause hors écran, et remplacés par une image sur les appareils lents (mode léger automatique).',
  },
};

export function qualityFor(plan?: string | null) {
  const b = BUDGET[plan || ''] || BUDGET.opale;
  return {
    rules: QUALITY_RULES,
    budget: { max_page_weight_kb: b.pageKB, max_javascript_kb: b.jsKB, mobile_score_min: 90, lcp_max_s: 2.5, cls_max: 0.1, inp_max_ms: 200 },
    effects: b.effects,
  };
}
