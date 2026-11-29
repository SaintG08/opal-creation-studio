# Qualité et performance des sites clients

Chaque site livré doit être **rapide, sans bug, sans blocage et sans saccade**, quelle que soit la formule. Diamant ajoute des effets, pas de la lenteur.

## Les objectifs (toutes formules)

| Mesure | Objectif |
|---|---|
| Score PageSpeed mobile | ≥ 90 (performance, accessibilité, bonnes pratiques, SEO) |
| Affichage principal (LCP) | < 2,5 s sur mobile 4G |
| Décalages de mise en page (CLS) | < 0,1 |
| Réaction au clic (INP) | < 200 ms |
| Poids de la page d'accueil | Quartz < 900 Ko · Opale < 1,2 Mo · Diamant < 1,8 Mo |
| JavaScript | Quartz < 60 Ko · Opale < 90 Ko · Diamant < 650 Ko (3D comprise, chargée après le contenu) |

## Les 11 règles des agents

Elles sont envoyées avec chaque tâche par l'API (`quality` dans `/api/agent/jobs`) et rappelées dans chaque dossier de validation. La liste exacte est dans `src/lib/quality.ts`.

1. Score PageSpeed mobile ≥ 90.
2. LCP < 2,5 s, CLS < 0,1, INP < 200 ms.
3. Images WebP ou AVIF en 2 tailles avec `srcset`, dimensions indiquées, chargement différé sous la ligne de flottaison.
4. Image principale avec `fetchpriority="high"`.
5. 2 polices au maximum, hébergées sur le site, en WOFF2.
6. Animations sur `transform` et `opacity` seulement ; arrêt si « réduire les animations ».
7. Pas de bibliothèque lourde pour une seule fonction ; scripts tiers (réservation, carte, vidéo) chargés au clic.
8. Site statique Astro sur Cloudflare Pages, cache long pour les fichiers versionnés.
9. Testé sur iPhone Safari, Android Chrome, Firefox et Edge ; aucun défilement horizontal à 360 px.
10. Formulaires et liens testés dans toutes les langues ; aucune erreur dans la console.
11. Traductions faites à partir des textes validés, puis relues par une seconde passe automatique (sens, termes du métier, prix, horaires, noms propres). C'est la promesse faite aux clients sur le site et dans les CGV : aucune langue n'est livrée sans cette relecture.

## Diamant : des effets sans lenteur

- La 3D se charge **après** le contenu, quand le navigateur est au repos, et seulement si WebGL fonctionne.
- Elle se met en pause hors de l'écran, passe à 30 images par seconde quand personne ne bouge la souris.
- Si l'appareil peine, elle réduit sa résolution, puis s'arrête et laisse une image fixe (mode léger automatique).

C'est le même système que sur le site d'Opal Creation Studio (`src/components/PerfBoot.astro`, `src/scripts/perf.ts`, `src/scripts/opal-scene.ts`) : les agents le réutilisent.

## Le contrôle avant validation

Dans la boîte de validation, les dossiers « Site complet », « Mise en ligne » et « Modification » ont un bouton **⚡ Mesurer la performance**. Il interroge Google PageSpeed (gratuit) et affiche les 4 scores, l'affichage principal, les décalages et le poids.

- Score ≥ 90 : tu peux valider.
- Score < 90 : « Corriger » renvoie le site à l'agent avec les chiffres.

La mesure ne fonctionne que sur un site publié sur Internet. Un secret facultatif `PAGESPEED_KEY` (clé Google gratuite) augmente le nombre de mesures par jour.
