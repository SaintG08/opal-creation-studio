# Abonnements par formule et éditeur client : design (2026-12-03)

Suite d'Opal Deluxe (`2026-11-30-opal-deluxe-design.md`, branche `refonte-deluxe`). Décidé avec le fondateur le 2026-12-03.

## 1. Intention

Les offres promettent un « espace d'administration » (Opale) et une « administration complète » (Diamant), mais les sites clients sont des pages fixes construites sur le PC du fondateur : rien ne permet au client de changer quoi que ce soit. En parallèle, le fondateur veut un revenu mensuel qui couvre le domaine, l'hébergement, les IA et son temps.

Le modèle retenu :

- **Le site se paie une fois** (Quartz 490 €, Opale 990 €, Diamant 1 690 €, 50/50 comme aujourd'hui).
- **L'abonnement devient obligatoire et dépend de la formule.** Il garde le site en ligne et paie le suivi. Il remplace « Tranquillité 100 €/mois facultatif ».
- **Le client modifie lui-même ce qui bouge souvent** (horaires, coordonnées, annonces, disponibilités, prix, produits, photos…), dans la limite de sa formule. **Le fondateur garde tout ce qui touche au design** (pages, mise en page, animations) : le client le lui demande, et c'est inclus dans l'abonnement, au niveau de sa formule.
- **Une demande au-dessus de la formule** (un client Opale qui veut du Diamant) passe par un **changement de formule** : le client paie la différence.
- **Chaque modification du client arrive chez le fondateur comme une proposition** (avant / après). Il valide d'un clic ; la traduction, la construction et la mise en ligne se font ensuite toutes seules, sans son PC.

Réussite : un client Opale change ses horaires et ses prix en deux minutes ; le fondateur reçoit la proposition sur son téléphone, clique « Valider », et le site est à jour dans les 6 langues quelques minutes plus tard.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Trois abonnements, mensuels ou annuels, partout cohérents (offres, configurateur, espace client, admin, conditions, finances).
- Un éditeur de contenu dans l'espace client, limité par formule.
- Une boîte de validation dans l'admin, avec l'avant / après.
- Une publication automatique : traduction, construction, mise en ligne, sans le PC du fondateur.
- Le client voit où en est chaque modification (envoyée, validée, en ligne, refusée).
- Un changement de formule simple depuis l'espace client.

**Non-objectifs**
- Le client ne touche ni au design, ni aux pages, ni aux animations, ni aux couleurs.
- Pas de système de réservation : « disponibilités » affiche des places restantes, il ne prend pas de rendez-vous.
- Pas d'édition visuelle sur la page (WYSIWYG) : des formulaires simples.
- Pas de traduction écrite à la main par le client : les autres langues sont traduites automatiquement.
- Pas de plusieurs utilisateurs par client.

**Anti-objectifs** (échec même si ça « marche »)
- Une modification du client qui casse le site ou sa mise en page.
- Une modification qui part en ligne sans que le fondateur l'ait vue, hors des champs rapides du §11 (annonce, horaires, disponibilités).
- Un client qui se sent pris en otage : à l'arrêt de l'abonnement, il récupère son domaine et une copie de son site.
- Un coût fixe pour le fondateur (tout doit tenir dans des offres gratuites).
- Des promesses que le fondateur, étudiant, ne peut pas tenir (« illimité » sans cadre).

## 3. Contraintes

- Budget 0 € : Cloudflare (Pages, D1, R2, Workers AI en offre gratuite), GitHub Actions (offre gratuite du dépôt privé), Stripe (frais par paiement seulement). Aucun paquet payant.
- Le dépôt `SaintG08/opal-creation-studio` doit rester **privé** : il contient `clients/`.
- Back-end conservé : Astro 5 sur Cloudflare, D1 `DB`, R2 `FILES`, Stripe et Resend en REST, migrations dans `src/lib/db.ts` (`MIGRATIONS`).
- Prix : seule source `src/lib/pricing.ts`. Aucune page ne recopie un montant.
- Textes en français, « nous », vouvoiement, espace insécable avant `€ h min % : ? !` (écrire `&nbsp;` dans les gabarits Astro : un U+00A0 collé à `{…}` est perdu à la compilation).
- Le kit client reste statique (0 script en Quartz) : le contenu modifié est intégré à la construction, jamais chargé en direct.
- Tests : `node --test tests/` pour la logique pure, comme aujourd'hui.
- Mode développement (`DEV_MODE=1`) : tout doit se tester en local sans compte GitHub, Cloudflare ni IA (voir §8.2 et §8.3).

## 4. Approches considérées

1. **Le client écrit, le fondateur valide, la publication est automatique (retenue).** Le contenu vit dans la base du studio ; une validation déclenche GitHub Actions qui traduit, construit et publie. Le fondateur garde le contrôle pour un clic, sans PC allumé. Coût : une vraie chaîne de publication à construire.
2. **Le client écrit, un agent publie sous 24 h depuis le PC.** Réutilise `npm run site` tel quel, mais il faut que le PC ou les agents tournent : contraire au peu de temps du fondateur.
3. **Le client publie seul, sans validation.** Le plus rapide pour le client, mais le fondateur perd la main sur la qualité, et il a dit vouloir être contacté pour chaque changement.

Dans tous les cas le contenu modifiable est lu au moment de la construction : un site qui chargerait ses horaires en direct casserait la règle « 0 script » de Quartz et le référencement.

## 5. Les abonnements

`src/lib/pricing.ts` : `SUBSCRIPTION` (prix unique) devient `SUBSCRIPTIONS`, un abonnement par formule. Chaque formule garde son prix de site.

| | Quartz | Opale | Diamant |
|---|---|---|---|
| Mensuel | 49 € | 99 € | 150 € |
| Annuel (2 mois offerts) | 490 € | 990 € | 1 500 € |
| Inclus pour tous | hébergement, certificat SSL, domaine au nom du client, sauvegardes, mises à jour techniques | | |
| Le client modifie lui-même | annonce, horaires, coordonnées | + disponibilités, prestations et prix, actualités, photos, textes principaux | + FAQ, avis, boutique |
| Modifications faites par le studio | textes et photos | + sections, petites retouches de mise en page | + nouvelles pages (1 par trimestre incluse, les suivantes sur devis), animations |
| Délai | une demande à la fois, sous 48 h ouvrables | | |

- Nom commercial : on garde **Tranquillité** comme nom de la famille d'abonnements (« Tranquillité Opale », 99 €/mois), pour ne pas jeter le travail de marque. *(choix de conception)*
- Champs : `SUBSCRIPTIONS[plan] = { monthly, yearly, edits: EditScope, studio: string[], features: string[] }`. Un helper `subscriptionPrice(plan, billing)`.
- Base : `projects.monthly_price` reçoit le prix mensuel de la formule ; nouvelle colonne `projects.billing` (`mois` | `an`, défaut `mois`). Le revenu mensuel (MRR) compte un abonnement annuel pour `yearly / 12`.
- **Démarrage** : à la mise en ligne, comme aujourd'hui. Le premier mois (ou la première année) est demandé avec le solde.
- **Stripe** : Checkout en mode abonnement avec `price_data` (`recurring.interval` = `month` ou `year`), montant tiré de `pricing.ts`. Dev : paiement simulé comme aujourd'hui.
- **Impayé** : Stripe relance seul. Après 14 jours en `past_due`, l'admin voit « à mettre hors ligne » ; la mise hors ligne reste un clic du fondateur (§8.4). *(choix de conception)*
- **Résiliation** (`cancel_at_period_end`, déjà en place) : le site reste en ligne jusqu'à la fin de la période payée, puis passe hors ligne. Le client garde : son domaine (transfert sur demande) et le fichier de son site (§8.5).
- Changement de formule : §10.

À mettre à jour (aucune page ne recopie un prix) :
- accueil, scène Offres : le bloc « Tranquillité facultative » devient « Abonnement compris dans chaque formule », avec mensuel / annuel ;
- tableau comparatif ;
- configurateur `/commander` : plus de case Tranquillité ; un choix « payer par mois / par an » ; le récapitulatif montre le site (paiement unique) et l'abonnement de la formule (« démarre à la mise en ligne ») ;
- `src/lib/order.ts` (validation, colonnes, tests), `api/projet/create.ts` ;
- espace client « Factures et options » : abonnement de la formule, mensuel/annuel, résiliation (texte : le site passe hors ligne à la fin de la période, domaine et fichier conservés) ;
- admin : fiche client, finances (MRR/ARR avec l'annuel), factures ;
- `src/lib/brief.ts`, e-mails de `workflow.ts`, `/conditions` (abonnement obligatoire, contenu par formule, 48 h, une demande à la fois, quota Diamant, impayé, fin d'abonnement), FAQ ;
- `docs/fabrication-sites.md` : l'hébergement final passe sur le compte Cloudflare du studio.

Les données de test existantes (anciens 149 €, 100 €) restent telles quelles : il n'y a pas encore de vrai client. *(choix de conception)*

## 6. Le contenu du site au studio

Aujourd'hui `clients/<slug>/site.json` et `clients/<slug>/photos/` ne vivent que sur le PC. Après la livraison, **la base du studio devient la source** du contenu.

- Table `site_content` : `project_id` (clé), `slug`, `json` (le `site.json` complet), `version` (entier), `updated_at`, `updated_by` (`studio` | `client` | `agent:<id>`).
- Photos dans R2 : `sites/<project_id>/photos/<nom>.<ext>`. Les photos ajoutées par le client passent par les contrôles d'envoi existants (`src/lib/files.ts` : type lu dans les octets, 10 Mo au plus, jamais de SVG du client inséré dans la page).
- Nouvelles commandes de la fabrique (`scripts/client-site.mjs`) :
  - `push <slug>` : envoie `site.json` et les photos au studio (API agent). Refusé si la version du studio est plus récente que celle tirée en dernier (`clients/<slug>/.version`), pour ne jamais écraser une modification du client.
  - `pull <slug>` : récupère le contenu et les photos du studio, écrit `.version`.
  - `publish <slug>` : pour le mode local, enchaîne `pull`, `build`, `deploy` et prévient le studio.
- API agent (jeton d'agent, comme les autres) : `GET /api/agent/site/<project>` (contenu + liste des photos), `PUT /api/agent/site/<project>` (avec `version` attendue), `GET /api/agent/site/<project>/photo/<nom>`.
- À la livraison (statut `livre`), le flux existant demande le `push` ; la fiche admin indique « contenu au studio : version N » ou « pas encore envoyé ».

## 7. L'éditeur du client (`/dashboard/contenu`)

Nouvelle entrée de menu **« Modifier mon contenu »** dans l'espace client, visible dès que le site est en ligne. Sans abonnement actif, la page s'affiche verrouillée avec le bouton d'activation.

**Principe** : des formulaires pré-remplis avec le contenu actuel, dans la langue principale du site. Le client modifie, voit un aperçu de la section, puis clique **« Envoyer au studio »**. Rien ne part en ligne à ce moment.

**Sections par formule** (`EditScope`, dans `src/lib/edits.ts`) :

| Section | Champs du `site.json` | Quartz | Opale | Diamant |
|---|---|---|---|---|
| Annonce (nouveau bloc) | `notice` : texte court, date de début, date de fin, ton (info, fermeture, promotion) | ✓ | ✓ | ✓ |
| Horaires | `hours.*`, `hours.note` | ✓ | ✓ | ✓ |
| Coordonnées | `brand.phone`, `email`, `address`, `maps_url`, `instagram`, `facebook`, `booking_url` | ✓ | ✓ | ✓ |
| Disponibilités (nouveau bloc) | `availability` : liste de créneaux ou d'événements (titre, date, places restantes, complet) | | ✓ | ✓ |
| Prestations et prix | `offer.groups[].items[]` : nom, description, prix, durée ; ajouter, retirer, réordonner dans un groupe existant. `prices.items[]` de la même façon | | ✓ | ✓ |
| Actualités | `news[]` : ajouter, modifier, retirer | | ✓ | ✓ |
| Photos | `gallery.images[]` : remplacer, ajouter, retirer, texte alternatif ; photo du héros et de « À propos » : remplacer | | ✓ | ✓ |
| Textes principaux | `hero.title`, `hero.text`, `about.text[]`, `contact.text` | | ✓ | ✓ |
| FAQ | `faq[]` | | | ✓ |
| Avis | `reviews.items[]` | | | ✓ |
| Boutique | `shop.items[]` : nom, description, prix, photo, badge, lien de paiement Stripe (`https://buy.stripe.com/…` seulement) | | | ✓ |

**Règles serveur** (pures, testées, dans `src/lib/edits.ts`) :
- Une liste blanche de chemins par formule ; tout autre chemin est refusé, quoi que le navigateur envoie.
- Longueurs maximales par champ (titre 90, texte court 280, paragraphe 900…), pas de HTML, liens `https://` seulement, téléphone et e-mail validés.
- Le nombre d'éléments est plafonné (ex. 40 prestations, 60 photos, 20 produits) pour protéger la mise en page.
- Une proposition = un **jeu de changements** (`changeset`) : liste `{ path, before, after }`, calculée côté serveur à partir du contenu de la version de départ. Si la version a bougé entre-temps, le serveur refuse et le client recharge.
- Une seule proposition en attente par client : la suivante complète celle en attente tant qu'elle n'est pas validée. *(choix de conception)*

**Suivi pour le client** : sous l'éditeur, la liste de ses propositions avec leur état (envoyée, validée, en ligne, refusée avec le motif), et la date de mise en ligne.

## 8. Validation et publication

### 8.1 Boîte de validation (`/admin/modifications`)
- Liste des propositions en attente, la plus ancienne en premier, avec le client et sa formule. Compteur dans le menu de l'admin.
- Une proposition s'ouvre en **avant / après** par section (textes côte à côte, photos en vignettes).
- Boutons : **Valider et publier**, **Refuser** (motif obligatoire, envoyé au client), **Corriger puis publier** (le fondateur ajuste un champ avant de valider).
- Les propositions entrent aussi dans « Production » comme une tâche de type `publication`, pour que les agents les voient. *(choix de conception)*

### 8.2 Traduction
- À la validation, chaque texte modifié dans la langue principale est traduit vers les autres langues du site par **Workers AI** (liaison `AI`, modèle de traduction `@cf/meta/m2m100-1.2b`, offre gratuite). Les noms propres, prix, horaires et adresses ne sont pas envoyés à la traduction.
- Le résultat est écrit dans le contenu, version +1, `updated_by = client`.
- Si la traduction échoue, la publication part quand même avec le texte principal recopié dans les autres langues, et l'admin affiche « traduction à refaire » (une tâche agent).
- Dev : sans liaison `AI`, une traduction factice (texte d'origine précédé de `[nl]`, etc.) permet de tester.

### 8.3 Construction et mise en ligne
- La validation appelle l'API GitHub (`repository_dispatch`, événement `publish-site`, avec `project_id` et `version`) grâce au secret `GITHUB_DISPATCH_TOKEN` (jeton à droits limités à ce dépôt).
- Workflow `.github/workflows/publish-site.yml` :
  1. installe les dépendances (avec cache) ;
  2. `npm run site -- pull <slug>` via l'API agent (secret `OCS_PUBLISH_TOKEN`, un agent nommé « Publication » créé dans `/admin/agents`) ;
  3. `npm run site -- build <slug>` (qui lance `check --strict` : un contenu incomplet bloque la publication) ;
  4. `wrangler pages deploy` sur le compte Cloudflare du studio (secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), projet `ocs-<slug>` ;
  5. envoie au studio une copie du site construit (`dist.zip`, R2 `sites/<project>/export/site-<version>.zip`, on garde les 3 dernières) ;
  6. rappelle le studio (`POST /api/agent/publications/<id>`) avec le résultat et le lien vers le journal GitHub.
- Le client reçoit « Votre modification est en ligne » (e-mail + espace client). En cas d'échec, seul le fondateur est prévenu, avec le journal.
- Dev / sans jeton GitHub : la validation crée la publication en état « à publier en local » ; `npm run site -- publish <slug>` la termine depuis le PC.

### 8.4 Hors ligne
- Bouton **Mettre hors ligne** sur la fiche client (impayé, fin d'abonnement) : publie à la place du site une page simple « Site momentanément indisponible » aux couleurs du client, par le même workflow (mode `offline`). **Remettre en ligne** republie la dernière version.

### 8.5 Fin d'abonnement
- L'espace client propose **« Télécharger mon site »** (le dernier `dist.zip`) dès que l'abonnement est résilié, et pendant 90 jours après la fin.
- Le domaine : bouton « Demander le transfert de mon domaine » qui crée une demande pour le fondateur (le code de transfert est envoyé à la main).

## 9. Modifications faites par le studio (« Demandes »)

L'écran « Demandes » existant reste la voie pour tout ce que le client ne peut pas faire lui-même.
- Le texte d'en-tête dit ce qui est inclus pour sa formule (tiré de `SUBSCRIPTIONS[plan].studio`) et renvoie vers « Modifier mon contenu » pour le reste.
- Une demande à la fois en cours ; les suivantes attendent dans l'ordre. Délai affiché : 48 h ouvrables.
- L'admin peut marquer une demande **« Hors formule »** : le client voit alors « Cette demande relève de la formule Diamant » avec le bouton **Changer de formule**, ou « Sur devis ».
- Diamant : compteur « nouvelle page incluse ce trimestre : 0 / 1 », calculé par une fonction pure (trimestre civil, fuseau du studio).

## 10. Changement de formule

- Espace client, « Factures et options » : **Changer de formule** montre, pour chaque formule supérieure, la différence de prix du site et le nouvel abonnement.
- Le client confirme : un paiement `upgrade` de la différence (Checkout comme les autres paiements). Une fois payé : `projects.plan` change, l'abonnement Stripe est mis à jour (`POST /v1/subscriptions/{id}` avec le nouvel `items[0][price_data]`, prorata de Stripe), et une tâche « Passage en <formule> » arrive en production (le studio applique le design de la nouvelle formule).
- Pas de descente de formule en libre-service : sur demande. *(choix de conception)*

## 11. Champs rapides : publication directe (décidé le 2026-12-03)

Le fondateur a choisi l'option B. **Annonce, horaires et disponibilités** (`notice`, `hours`, `availability`) partent en ligne dès que le client enregistre : la proposition est validée automatiquement (`validated_by = auto`), puis suit la même traduction et la même publication (§8.2, §8.3). Le fondateur est seulement prévenu (compteur « publié directement » dans `/admin/modifications`, avec l'avant / après consultable et un bouton **Annuler** qui republie la version précédente).

Si une proposition mélange des champs rapides et d'autres champs, elle est coupée en deux : la partie rapide part tout de suite, le reste attend la validation.

Toutes les autres sections passent par la validation du fondateur (§8.1).

## 12. Découpage du travail

Les lots ne touchent pas les mêmes fichiers.

| Lot | Fichiers | Dépend de |
|---|---|---|
| **A Offre et abonnements** | `src/lib/{pricing,order,stripe,finance,brief}.ts`, `src/lib/workflow.ts` (e-mails et activation), `src/pages/api/projet/create.ts`, `src/pages/commander.astro`, `src/scripts/commander.ts`, `src/pages/index.astro` (scène Offres), `src/pages/conditions.astro`, `src/pages/dashboard/factures.astro`, `src/pages/admin/{finances,factures}.astro`, `src/pages/admin/clients/[id].astro` (bloc abonnement), tests | — |
| **B Contenu au studio** | `src/lib/db.ts` (table `site_content`, colonnes), `src/lib/siteContent.ts`, `src/pages/api/agent/site/**`, `scripts/client-site.mjs` (`push`, `pull`, `publish`), `docs/agents-api.md` | — |
| **C Nouveaux blocs du kit** | `client-kit/src/lib/site.ts` (types `notice`, `availability`), `client-kit/src/components/*`, `client-kit/src/pages/[...path].astro`, check de complétude, exemples `clients/exemple-*/site.json` | — |
| **D Éditeur client** | `src/lib/edits.ts`, `src/pages/dashboard/contenu.astro`, `src/pages/api/client/contenu.ts`, menu de la console, tests | B, C |
| **E Validation et publication** | `src/lib/publish.ts`, `src/lib/translate.ts`, `src/pages/admin/modifications.astro`, `src/pages/api/admin/modifications.ts`, `src/pages/api/agent/publications/**`, `.github/workflows/publish-site.yml`, `wrangler.jsonc` (liaison `AI`), fiche admin (hors ligne, version), tests | B, D |
| **F Demandes, formule, fin** | `src/pages/dashboard/demandes.astro`, `src/pages/admin/demandes.astro`, changement de formule (`api/client/action.ts`), téléchargement du site, transfert de domaine, quota Diamant | A, E |

## 13. Ce qui reste au constructeur

- Les libellés exacts des écrans, dans les règles d'écriture du §3.
- La forme des formulaires de l'éditeur (une page à onglets par section, ou des sections dépliables), tant que tout marche au clavier et sur mobile.
- Le détail des limites de longueur, tant qu'aucune ne casse la mise en page des trois démos.

## 14. À faire par le fondateur (hors code)

- Rendre le dépôt GitHub privé s'il ne l'est pas, créer le jeton `GITHUB_DISPATCH_TOKEN` et les secrets du workflow.
- Créer le compte Cloudflare du studio, la base D1, le seau R2, activer Workers AI, créer le jeton `CLOUDFLARE_API_TOKEN` (droits « Pages »).
- Relier le domaine de chaque client à son projet Cloudflare Pages (onglet « Domaines personnalisés »), une fois par client.
- Faire relire les nouvelles conditions (abonnement obligatoire).
