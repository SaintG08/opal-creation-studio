# Opal Deluxe : design de la refonte (2026-11-30)

Source : cahier des charges « Refonte Plateforme Web Deluxe, Offre Diamant & Espace Admin » (PDF du fondateur). Les 4 images de référence montrent des villes éco-futuristes : tours organiques blanches, terrasses végétales, dômes de verre, rivières, ponts courbes, lumière de jour brumeuse.
La carte de l'existant est dans les notes de session (opal-map.md). Branche : `refonte-deluxe` (partie de `refonte-opal`).

Décisions du fondateur :

- **La rue de nuit est retirée.** L'historique git la garde. L'accueil devient de jour, éco-futuriste et compact.
- **Agents = agents IA nommés.** Chacun a son nom, son rôle et son propre jeton. Le fondateur leur attribue des dossiers et voit leur charge et leur avancement.
- **Générateur = brouillon complet + contrôle.** Chaque page reçoit un vrai texte de départ, et la livraison est bloquée tant qu'un contenu manque.

## Contraintes générales

- Budget 0 €. **Aucune installation de paquet** : on utilise three 0.170, Tailwind 4, Astro 5.18 et les polices déjà installées. Les graphiques sont en SVG écrit à la main. Il n'y a pas d'image de stock : la 3D est procédurale, et les démos reprennent les photos déjà présentes dans `clients/*/photos`.
- Le back-end est conservé : commande → aperçu → acompte → final → solde, D1/R2, Stripe et Resend en REST. Le schéma évolue par `MIGRATIONS` dans `src/lib/db.ts` : les ALTER peuvent échouer, et les nouvelles tables passent par `CREATE TABLE IF NOT EXISTS`.
- Prix : la seule source est `src/lib/pricing.ts`. Quartz 490 €, Opale 990 €, Diamant 1 690 €, en paiement unique 50/50. Tranquillité 100 €/mois, en option. Aucune page ne recopie un prix.
- Textes en français, en « nous », avec le vouvoiement. Espace insécable avant € h min % : ? !. Pas de tournures d'IA (pas de « pas X mais Y », pas de triades forcées, pas de tirets partout, pas de superlatifs creux). Les textes de l'interface restent courts.
- Accessibilité :
  - contraste AA ;
  - focus visible ;
  - navigation au clavier sur tous les onglets et étapes ;
  - `prefers-reduced-motion` coupe toute animation : l'entrée 3D est remplacée par un fondu court ;
  - zones tactiles de 44 px minimum ;
  - pas de `maximum-scale`.
- Performance :
  - three.js est chargé à la demande (import dynamique), jamais dans le script principal ;
  - pas de post-process sur mobile ;
  - en mode « lite » (mobile modeste, `saveData`, mouvement réduit), on affiche une image fixe en CSS ;
  - l'admin et l'espace client ne chargent **aucune** 3D.
- Tests : il n'y a pas de runner installé. On utilise `node --test` (Node 26 lit le TypeScript en natif) dans `tests/*.test.ts` pour la logique pure : finances, agents, validation du configurateur, complétude du générateur. Les imports utilisent l'extension `.ts`. Pour vérifier les types : `npx tsc --noEmit` sur les fichiers concernés si c'est utile. Le build complet est lancé centralement.

## 1. Direction artistique « Cité d'opale »

Le principe : une cité de jour faite de nacre blanche et de verdure. La lumière y prend les couleurs du logo, une géode d'opale aux pastels lavande, rose, ciel, menthe et beurre.

Tokens (`src/styles/ui.css`, qui reste la base de Site et Console) :

- **Fond** : `--paper` #f7f8f6, un blanc nacré légèrement chaud. Il est complété par `--pearl` #fbfbf9 et `--mist` #eef3f1.
- **Encre** : #2b2f45 (logo), puis ink-2 #474b62, muted #62677c (contraste AA sur paper), faint #9a9fb1.
- **Verdure** (nouveau, pour la nature des références) :
  - `--leaf` #3f7d5c ;
  - `--moss` #2f5d46, pour le texte sur fond clair ;
  - `--fern` #8cc49f ;
  - `--canopy` #dcefe2.
- **Eau** : `--lagoon` #7cc7d9 et `--lagoon-ink` #1f6683.
- **Lumière du logo**, pour les auras, rayons, accents et dégradés : lavande #c9b8f2, rose #f3b9d8, ciel #a9ddf0, menthe #b5ebcf, beurre #f4df92. Chacune a ses variantes -soft et -ink, comme aujourd'hui.
- **Signature** : un dégradé « opale » lavande → rose → ciel → menthe, repris de `sky` dans le logo. Il ne sert qu'aux filets, aux halos et à un seul élément actif à la fois, jamais en aplat sur de grandes surfaces.
- **Typographies** :
  - titres : **Cormorant Garamond** (500, italique pour l'emphase) ;
  - interface et texte : **Geist** ;
  - chiffres et prix : Geist en `tabular-nums`.
- **Formes** :
  - rayons 14, 20 et 28 px ;
  - les cartes « verrière » ont un fond blanc à 72 % avec `backdrop-filter: blur(14px) saturate(1.2)`, un filet de 1 px blanc à 80 % et une ombre douce teintée encre à 6–10 % ;
  - un seul niveau de verre à la fois.
- **Logo** : `logo-nom.svg` sur fond clair, `icone.svg` en version compacte.
- **Mouvement** :
  - courbe ease-out `cubic-bezier(.23,1,.32,1)` ;
  - transitions de scène de 450 à 650 ms ;
  - micro-interactions de 120 à 180 ms ;
  - aucun rebond.

## 2. Accueil compact et entrée cinématique (`/`)

Fichiers :

- `src/pages/index.astro` (réécrit) ;
- `src/scripts/cite/{main,scene}.ts` ;
- `src/styles/cite.css`.

Les fichiers `rue/*`, `rue.css` et `home-trades.ts` sont supprimés s'ils ne servent plus ailleurs. Le dossier `scrollcraft/builds/opal-rue` est conservé.

**Coquille** : une scène fixe en 100svh, avec la ville en 3D en fond vivant. Une barre du haut porte le logo, la navigation par scènes, « Espace client » et le CTA « Composer mon site ». La page ne défile pas indéfiniment : chaque scène est un panneau, et un panneau long défile à l'intérieur, sur mobile seulement.

- Les scènes : **Accueil · Concepts · Réalisations · Offres · Composer** (FAQ et contact dans un `<dialog>`).
- Chaque scène a son ancre (`#concepts`…), ce qui permet les liens directs et le retour arrière (`history`).
- Changer de scène déplace la caméra vers un point de vue propre à la scène et fait passer le panneau en fondu avec un léger déplacement.
- Clavier : flèches gauche/droite dans la navigation, Échap ferme les dialogues.
- Sans JavaScript, toutes les sections s'affichent l'une sous l'autre : la page reste lisible et indexable.

**Entrée cinématique** (au premier affichage de la session, avec un bouton « Passer », environ 3,5 s) :

- La caméra part du fond de la brume et avance vers la cité.
- La brume se dissipe : densité du brouillard et voiles de brume en sprites qui s'écartent.
- Des rayons volumétriques en cônes additifs, aux couleurs du logo, traversent la scène, avec des halos (sprites) et des particules de pollen pastel.
- Ensuite, l'interface apparaît en fondu, et la scène continue de dériver lentement.

**La cité** (three.js procédural, sans modèle externe) :

- tours organiques blanches : `LatheGeometry` effilées, terrasses en anneaux avec du végétal en instances ;
- plateformes en « champignon » (réf. 2) ;
- un grand dôme géodésique de verre (réf. 3) : icosaèdre détaillé, avec un fil de structure et une coque transparente ;
- passerelles courbes (tubes sur `CatmullRomCurve3`) ;
- une rivière qui reflète le ciel, des arbres en instances, un ciel en dégradé jour ;
- matériaux Lambert ou Standard sobres, `mergeGeometries` par matériau, `compileAsync`, bloom léger sur ordinateur uniquement.

Sur mobile, la scène est allégée (moitié des objets, pas de post-process). En mode lite, une image fixe en CSS la remplace (dégradés plus silhouettes SVG).

**Le module brume** (`shared/mist-intro.ts`) est réutilisable, et l'accueil comme les sites Diamant l'utilisent.

- API : `mountMistIntro({ renderer?, scene?, camera?, container, colors: string[], duration, onDone, lite })`.
- Il ajoute à une scène three existante, ou à un canvas transparent posé sur un héros, les voiles de brume, les rayons, les halos et les particules aux couleurs données, puis anime leur dissipation.

**Contenu des scènes** (prix tirés de `pricing.ts`) :

- **Accueil** : un titre fort et court (Cormorant), un sous-titre, deux CTA (Composer mon site / Voir les réalisations) et trois repères (Aperçu gratuit avant de payer · Sites complets multi-pages · 6 langues).
- **Concepts** :
  - quatre cartes : Sur mesure · Complet et multi-pages · Pensé pour mobile et rapide · Entrée 3D signature (Diamant) ;
  - le parcours en 4 étapes, en compact : aperçu gratuit → acompte 50 % → site final → solde et mise en ligne.
- **Réalisations** (démos interactives par niveau) :
  - onglets Quartz · Opale · Diamant ;
  - un aperçu réel (`<iframe loading="lazy">`) du site de démo construit par le générateur, servi depuis `/realisations/<slug>/` ;
  - bascule ordinateur / tablette / mobile, bouton « Ouvrir en plein écran » ;
  - une ligne qui dit ce que le niveau apporte ;
  - Diamant montre l'entrée en brume.
- **Offres** : deux blocs **visuellement séparés**.
  - **« Votre site — paiement unique »** : 3 cartes Quartz, Opale et Diamant. Chacune porte son prix, 50 % à l'aperçu validé, 50 % à la livraison, et 4 points. Opale est marquée « le plus choisi ». Diamant porte la mention « Entrée 3D signature ».
  - **« Tranquillité — abonnement mensuel, facultatif »** : une seule carte de 100 €/mois, sans engagement. Elle dit ce qui est inclus et qu'elle s'active à la commande ou plus tard depuis l'espace client.
  - Un lien ouvre le tableau comparatif (`<dialog>`).
- **Composer** : un mini-départ (choix du niveau et du thème) qui envoie vers `/commander?pack=…&theme=…`.

## 3. Configurateur (`/commander`)

C'est un formulaire en **étapes**, en amélioration progressive : un seul `<form>` dont les fieldsets restent visibles sans JS. Le JS les montre un par un, avec une barre d'étapes cliquable pour les étapes déjà faites, Suivant/Retour et une validation par étape.

Les étapes :

1. **Niveau** : Quartz, Opale ou Diamant, avec ce qu'apporte chacun. Le nombre de pages autorisées se met à jour.
2. **Thème** : lumen (café/restaurant), nacre (beauté/bien-être), chêne (artisans) et le nouveau **canopée** (éco-futuriste lumineux). Chaque thème a un aperçu et un lien vers sa démo.
3. **Forme et structure** : héros `split|bleed|center`, angles `square|soft|round`, ambiance `calme|vive` (densité d'animation). Quartz garde les réglages par défaut : les choix restent visibles mais marqués « dès Opale ».
4. **Pages** : Accueil et Contact sont toujours incluses, puis les pages proposées (À propos, Services/Produits avec fiches détaillées, Galerie, Avis, FAQ, Tarifs, Équipe, Actualités, Boutique pour Diamant), avec un plafond par niveau. Langues : 6, FR et NL par défaut.
5. **Couleurs et logo** : 2 sélecteurs (couleur principale, couleur d'accent) plus une note libre. Le logo est téléversé en option : png, jpeg, webp ou svg, 2 Mo maximum, stocké dans R2 `FILES` et dans la table `files` avec le type `logo`. Le SVG passe par `image/svg+xml` et n'est jamais servi en ligne sans `Content-Disposition` approprié, ni inséré dans le DOM.
6. **Besoins** : secteur, objectif, délai, site actuel, domaine, inspirations, fonctions (réservation, WhatsApp, boutique…).
7. **Vous** : nom, société, e-mail, téléphone, consentement.

Le récapitulatif reste collant sur ordinateur, et devient une barre en bas sur mobile. Il montre deux blocs séparés :

- « Votre site : paiement unique », avec le prix, l'acompte et le solde ;
- « Tranquillité : abonnement facultatif », avec une case à cocher et la mention « démarre à la mise en ligne, sans engagement ».

Il rappelle aussi « Rien à payer aujourd'hui ». Un **mini-aperçu en direct** (une carte de site miniature) suit le thème, la forme et les couleurs.

Côté serveur, `api/projet/create.ts` :

- valide les nouveaux champs ;
- enregistre en base les colonnes de migration `projects.layout` (JSON `{hero,shape,mood}`), `projects.accent2` et `projects.logo_file_id` ;
- recalcule le prix comme aujourd'hui ;
- conserve le pot de miel et le contrôle d'origine.

La logique de validation pure est dans `src/lib/order.ts`, testée.

## 4. Espace client (`/dashboard/*`, layout Console)

Il reprend le thème deluxe, sans 3D, et doit être rapide.

- **Vue d'ensemble** : l'état du projet en 4 étapes avec la prochaine action en évidence, les montants dus, les derniers événements.
- **Mon site** (nouveau, ou dans `projet.astro`) :
  - un aperçu en direct du site via `<iframe>` (preview_url, final_url ou live_url selon l'étape), avec bascule ordinateur / tablette / mobile et « Ouvrir » ;
  - les demandes d'ajustement, qui reprennent les actions existantes (changement d'aperçu, corrections) ;
  - le cahier des charges en lecture.
- **Factures et options**, en deux sections séparées :
  - **Achat du site** : acompte et solde, payés ou à payer, reçus ;
  - **Abonnement Tranquillité** : son statut (aucun, à activer, actif, impayé, résilié) et les actions **Activer** (checkout abonnement existant) et **Résilier**. Résilier passe par une confirmation, puis le serveur appelle Stripe `POST /v1/subscriptions/{id}` avec `cancel_at_period_end=true` (simulé en dev). Le statut devient `resiliation_prevue` jusqu'à `customer.subscription.deleted`.
- **Demandes** : les tickets Tranquillité, inchangés côté logique.

## 5. Admin (`/admin/*`, layout Console)

Il reprend le même thème, **sans 3D ni brume**. Il doit être dense, lisible et rapide.

- **Vue d'ensemble** : les indicateurs (ventes uniques encaissées, MRR, ARR, taux d'abonnement actif), le pipeline et les dernières commandes.
- **Commandes** (`/admin/clients` et sa fiche) : la liste des projets avec niveau, statut, montant, agent attribué et date. On peut filtrer par statut, niveau et Tranquillité. La fiche montre le cahier des charges complet, le logo téléversé, l'aperçu du site en `<iframe>` et l'attribution d'un agent.
- **Agents** (`/admin/agents`, nouveau) :
  - Table `agents` : id, name, role, kinds (CSV des types de tâches : apercu, final, livraison, modification), token_hash (SHA-256), active, created_at, last_seen_at. Les tâches reçoivent `tasks.agent_id` par migration.
  - Création d'un agent : son jeton n'est montré **qu'une fois**. On peut le régénérer, désactiver l'agent, et lui attribuer ou retirer une tâche.
  - Pour chaque agent : tâches en cours, en attente de validation, terminées ce mois, temps moyen, dernière activité et barre d'avancement de ses dossiers.
  - Authentification : `agentAuth.ts` accepte le jeton propre à l'agent (comparaison du hash en temps constant). Le `AGENT_TOKEN` partagé reste accepté comme agent « historique ».
  - Un agent ne voit que les tâches qui lui sont attribuées, ou celles qui ne le sont pas et correspondent à ses `kinds`. `start` attribue la tâche à l'agent s'il n'y en avait pas.
- **Finances** (`/admin/finances`, nouveau, et résumé sur la vue d'ensemble) :
  - Indicateurs distincts : ventes uniques (encaissé total, ce mois, en attente), revenu récurrent (MRR, ARR, encaissé en abonnements), taux d'abonnement actif (abonnés actifs ÷ sites livrés).
  - Le MRR prend `monthly_price` du projet, ou `SUBSCRIPTION.monthly` à défaut.
  - Graphiques en SVG faits à la main, interactifs (info-bulle au survol et au focus clavier, données accessibles en tableau `<details>`) :
    1. **Évolution des revenus** sur 6, 12 ou 24 mois (bascule) : deux séries, ventes uniques et abonnements ;
    2. **Ventes uniques vs abonnements** : barres empilées par mois ;
    3. **Répartition par niveau** : barres horizontales du revenu et du nombre de projets par Quartz, Opale et Diamant ;
    4. **Taux d'abonnement actif** dans le temps (ligne).
  - Toute l'agrégation est dans `src/lib/finance.ts`, pure et testée. Les pages ne font que des requêtes et l'affichage.
- Les autres pages (production, demandes, factures, messages) passent au nouveau thème. En production, on peut attribuer un agent à une tâche.

## 6. Générateur de sites clients (`scripts/client-site.mjs` + `client-kit/`)

- **`init` écrit un brouillon complet** :
  - `scripts/content/` contient une bibliothèque de textes par secteur (café/restaurant, beauté, artisan, plus un générique). Les textes sont en français et adaptés avec le nom, la ville et les réponses du configurateur.
  - Chaque page demandée reçoit tous ses blocs. Les services ont au moins 3 fiches détaillées, chacune avec sa propre page `services/<slug>`. La FAQ a au moins 5 questions. Contact contient les coordonnées et le formulaire.
  - Les langues autres que la principale reçoivent une copie marquée `"_todo_translate": true`.
  - Le niveau, le thème, la forme, les couleurs et le logo du projet sont repris.
- **`check --strict` bloque la livraison** si :
  - une page demandée manque ;
  - un texte est vide, contient « TODO » ou un texte de remplissage ;
  - une traduction est marquée `_todo_translate` ;
  - une fiche service est incomplète ;
  - le formulaire de contact n'a pas d'action ;
  - Diamant n'a pas son entrée en brume.

  `build` lance `check --strict`, et la fonction de complétude, pure, est testée.
- **Pages de détail** : le kit génère `services/<slug>` (titre, description longue, points, prix optionnel, image, CTA contact), traduites par la table des slugs.
- **Thème `canopee`** (`client-kit/src/themes/canopee/theme.css`) : la déclinaison client de la direction éco-futuriste (fond nacré, verdure, accents du client).
- **Entrée en brume Diamant** : le composant `client-kit/src/components/MistIntro.astro` utilise `shared/mist-intro.ts`, avec les couleurs `accent` et `accent2` du client. Il est automatique pour tout site Diamant (pas d'option pour le couper, sauf en mouvement réduit ou en mode lite), et passe par-dessus le héros (Scene3D ou photo). Les alias Vite et `server.fs.allow` sont réglés dans les deux configs Astro.
- **Base d'URL** : `OCS_BASE` permet de construire une démo sous `/realisations/<slug>/` (Astro `base`). Les liens internes passent par `href()`.
- **Démos** :
  - `clients/exemple-lumen` (Quartz), `clients/exemple-nacre` (Opale) et `clients/exemple-chene` (Diamant, thème passé à canopée ou gardé, avec entrée brume) sont reconstruits avec des textes complets ;
  - une commande `npm run site -- demos` les construit avec la bonne base et les copie dans `public/realisations/<slug>/` ;
  - les anciennes pages `src/pages/demos/*.astro` et `src/data/demos/*` sont retirées, avec des redirections `/demos/cafe` → `/realisations/exemple-lumen/` etc. dans `astro.config.mjs`. `pricing.ts` `THEMES[].demo` pointe vers les nouvelles adresses.

## 7. Découpage du travail (pour les agents)

Les fichiers ne se chevauchent pas d'un lot à l'autre. Un lot ne touche pas les fichiers d'un autre.

| Lot | Fichiers | Dépend de |
|---|---|---|
| **A1 Système visuel** | `src/styles/ui.css`, `src/layouts/Site.astro`, `src/layouts/Console.astro`, `src/components/ui/*` | — |
| **A2 Cœur back-end** | `src/lib/{db,workflow,stripe,agentAuth}.ts`, nouveaux `src/lib/{finance,agents,order}.ts`, `tests/*.test.ts`, `package.json` (script `test` uniquement) | — |
| **A3 Module brume** | `shared/mist-intro.ts`, `shared/README.md` | — |
| **B Accueil** | `src/pages/index.astro`, `src/scripts/cite/*`, `src/styles/cite.css`, suppression `src/scripts/rue/*`, `src/styles/rue.css`, `src/data/home-trades.ts` | A1, A3 |
| **C Configurateur** | `src/pages/commander.astro`, `src/scripts/commander.ts`, `src/pages/api/projet/create.ts`, `src/lib/pricing.ts` (seul lot qui le touche : thème canopée, formes, `THEMES[].demo` → `/realisations/exemple-<theme>/`) | A1, A2 |
| **D Espace client** | `src/pages/dashboard/*`, `src/pages/api/client/*` | A1, A2 |
| **E Admin** | `src/pages/admin/**`, `src/pages/api/admin/**`, `src/pages/api/agent/**`, `docs/agents-api.md` | A1, A2 |
| **F Générateur** | `scripts/client-site.mjs`, `scripts/content/*`, `client-kit/**`, `clients/exemple-*/site.json`, `public/realisations/**`, `src/pages/demos/*` et `src/data/demos/*` (suppression), redirections dans `astro.config.mjs` | A3 |

Le build complet (`npm run build`, puis `npm run site -- demos`), les captures et les commits sont faits centralement entre les phases.
