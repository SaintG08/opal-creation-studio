# Fabriquer le site d'un client

Chaque site client est fabriqué par le **kit** (`client-kit/`) à partir d'un seul fichier de contenu : `clients/<client>/site.json`.
Le design est commun et éprouvé (les thèmes Lumen, Nacre et Chêne de tes démos) ; seuls les textes, les photos, les couleurs et les pages changent.
Une IA (ou toi) ne touche donc qu'au contenu, jamais au code : pas de risque de casser le site.

Le kit fabrique les trois formules : **Quartz**, **Opale** et **Diamant**.

| | Quartz | Opale | Diamant |
|---|---|---|---|
| Design | Le modèle du thème, avec la couleur du client | Fait pour le client : palette complète, formes, mise en page de l'accueil, paire de polices | Comme Opale |
| Animations | Aucune, aucun script | Apparition douce au défilement, survols, entrée du titre | Opale, plus : 3D sur l'accueil, titres mot par mot, reflet sur les boutons, anneau de lumière sur les cartes, bandeau défilant, profondeur au défilement |
| Galerie | Grille de photos | Grille et plein écran (flèches, clavier, glisser sur téléphone) | Comme Opale |
| Réservation, carte | Liens | Agenda et carte sur la page contact, chargés seulement au clic | Comme Opale |
| Boutique | — | — | Page boutique avec liens de paiement Stripe |
| Pages | 3 au maximum | 7 au maximum, dont des pages sur mesure | 15 au maximum, dont des pages sur mesure |
| Poids maximal | 900 Ko par page, 0 script | 1 200 Ko par page, 90 Ko de script (le kit en utilise environ 4) | 1 800 Ko par page, 650 Ko de script (3D comprise, environ 477) |

Toutes les animations ne bougent que la position et la transparence, et s'arrêtent si le visiteur demande moins d'animations. Le contenu reste visible même sans script.

## La 3D et le mode léger (Diamant)

- **`design.scene`** :
  - `shards` : éclats facettés ;
  - `orbs` : sphères brillantes ;
  - `waves` : vague de points ;
  - `none` : pas de 3D.

  La scène prend les couleurs du client, et ses formes restent loin du texte.
- **Chargement** : la bibliothèque 3D (environ 470 Ko) ne se télécharge qu'après l'affichage complet de la page, quand le navigateur est au repos, et seulement sur l'accueil.
- **Mode léger automatique** : pas de 3D ni de bandeau défilant si le visiteur :
  - demande moins d'animations ;
  - économise ses données ou a une connexion lente ;
  - utilise un appareil modeste (2 Go de mémoire ou 2 cœurs au plus).
- **Adaptation en direct** : si l'appareil peine, la 3D baisse sa résolution, puis s'arrête. Le site s'en souvient pour le reste de la visite.
- **Économie** : pause hors écran et onglet caché, 30 images par seconde quand personne ne bouge.

## La boutique (Diamant)

Chaque produit renvoie vers un **lien de paiement Stripe**, que le client crée gratuitement dans son propre compte Stripe (Produits → Liens de paiement). L'argent va directement chez lui, sans serveur ni abonnement de plus.

```json
"pages": [..., "boutique", ...],
"shop": { "intro": {...}, "note": { "fr": "Retrait à l'atelier ou livraison…" },
  "items": [{ "name": {...}, "desc": {...}, "price": "49 €", "image": "planche", "badge": { "fr": "Pièce unique" }, "buy_url": "https://buy.stripe.com/…" }] }
```

## Les pages sur mesure (Opale, Diamant)

Au-delà des pages standard, `extra_pages` ajoute des pages propres au client. Chacune comprend :
- un titre, une introduction et une grande photo ;
- des sections texte et photo qui alternent de côté.

L'adresse se traduit dans chaque langue. Le contrôle refuse une adresse déjà prise par une page standard, et compte ces pages dans le maximum de la formule.

```json
"extra_pages": [{ "key": "cuisines", "label": { "fr": "Cuisines", "nl": "Keukens" }, "slug": { "fr": "cuisines-sur-mesure", "nl": "keukens-op-maat" },
  "title": {...}, "intro": {...}, "image": "cuisine-ilot", "sections": [{ "title": {...}, "text": [{...}], "image": "cuisine-claire" }] }]
```

Avec plus de 6 pages dans le menu, celui-ci se replie sur les écrans moyens pour ne jamais passer à la ligne.

Les exemples :
- **Quartz** : `clients/exemple-lumen` (café) ;
- **Opale** : `clients/exemple-nacre` (coiffure) ;
- **Diamant** : `clients/exemple-chene` (menuisier, 3D, boutique, 2 pages sur mesure).

## Le design sur mesure (Opale)

Dans `site.json`, le bloc `design` est ignoré en Quartz :

```json
"design": {
  "hero": "split",
  "shape": "soft",
  "font": "cormorant",
  "palette": { "bg": "#fcf8f6", "bg2": "#f3e6e4", "ink": "#2a1f26", "ink2": "#4f4249", "muted": "#6e6169", "line": "#eadbd8", "dark": "#3a2433", "accent2": "#8a5a3c" }
}
```

Les valeurs possibles :
- **`hero`** :
  - `split` : texte et photo côte à côte ;
  - `bleed` : photo en pleine largeur derrière le texte ;
  - `center` : texte centré puis photo large.
- **`shape`** :
  - `square` : angles droits ;
  - `soft` : légèrement arrondi ;
  - `round` : très arrondi, boutons en pilule.
- **`font`** (paire de polices) :
  - `fraunces` : chaleureux ;
  - `cormorant` : élégant ;
  - `archivo` : solide.
- **`palette`** : chaque couleur est facultative. Le contrôle refuse un texte trop peu lisible : contraste minimum de 4,5:1, la norme d'accessibilité.
- **Carte et agenda** : renseigne `brand.maps_embed` (lien « intégrer » de Google Maps ou d'OpenStreetMap) et `brand.booking_embed` (lien d'intégration de l'outil de réservation).

L'exemple complet est `clients/exemple-nacre/site.json` : salon de coiffure, palette prune, français et néerlandais.

## Les commandes de fabrication

À lancer dans le dossier `opal-creation-studio`. Le dossier de chaque fiche « Site complet » de l'espace studio les affiche déjà remplies.

1. `npm run site -- init <tâche>` crée `clients/<client>/site.json` à partir de la demande : formule, thème, langues, pages et fonctions. Tous les textes à écrire sont marqués `TODO`, et le brief du client est rangé dans `brief`.
2. Dépose les photos dans `clients/<client>/photos/`, puis remplace chaque `TODO` dans **chaque langue** du site. Nomme les photos ainsi :
   - `hero.jpg` pour la grande photo d'accueil ;
   - `about.jpg` pour la page « À propos » ;
   - n'importe quel nom pour la galerie (`toast.jpg` → `"src": "toast"`).
3. `npm run site -- build <client>` :
   - optimise les photos (WebP en 640, 1024 et 1600 px) et crée l'icône de l'onglet ;
   - contrôle le contenu ;
   - construit le site, puis le contrôle à nouveau.

   Pour voir le site pendant que tu l'écris : `npm run site -- dev <client>` (http://127.0.0.1:4330).
4. `npm run site -- deploy <client>` publie la version de vérification sur Cloudflare Pages (`https://ocs-<client>.pages.dev`). Il faut avoir lancé `npx wrangler login` une fois.
5. `npm run site -- submit <tâche> <lien>` rend le résultat. La fiche arrive dans ta boîte de validation, avec le bouton « ⚡ Mesurer la performance ».

## Après la livraison : pull et push

Après la livraison, le contenu vit au studio : le client en modifie une partie depuis son espace (horaires, annonce, prix…). **`pull` avant de toucher au site, `push` après.**

- `npm run site -- pull <client>` récupère `site.json` et les photos du studio. Pour un site que tu n'as pas encore sur ton ordinateur : `pull <client> --project <id>` (l'id `pr_…` est dans la fiche de la commande). Si ton `site.json` local était différent, il est gardé à part dans `site.local.json`.
- `npm run site -- push <client>` envoie `site.json` et tout le dossier `photos/` au studio (`.jpg`, `.png`, `.webp`, et `logo.svg`). Le premier `push` d'un site se fait juste après sa livraison.

Le fichier `clients/<client>/.version` retient la version sur laquelle tu travailles. Si le client a enregistré un changement entre-temps, `push` refuse : « Le client a modifié son contenu : lancez pull d'abord. » Rien n'est écrasé. Lance `pull`, refais ton changement, puis `push`.

## Ce que le contrôle vérifie

| Avant la construction (contenu) | Après la construction (site) |
|---|---|
| Aucun `TODO` oublié | Poids de chaque page sous le maximum de la formule (Quartz : 900 Ko) |
| Chaque texte présent dans chaque langue choisie | JavaScript sous le maximum (Quartz : 0 Ko en pratique) |
| Les photos citées existent, avec leur texte alternatif | Aucun lien interne cassé, aucune photo absente |
| Nombre de pages autorisé par la formule | Un titre principal (h1) sur chaque page |
| Horaires au bon format, e-mail et couleur valides | Aucun script externe ni iframe chargée d'office |
| Téléphone ou e-mail présent, numéro BCE, adresse | Chaque photo a un texte alternatif |

Avec `--strict`, la moindre remarque bloque. C'est à utiliser pour la version finale.

## Le format de `site.json`

- **Textes traduits** : `{ "fr": "Bonjour", "nl": "Hallo" }`. Un texte identique dans toutes les langues (un nom de plat, un prix) peut rester une simple chaîne.
- **Langues** : `"languages": ["fr", "nl", "en"]`. La première langue est à la racine (`/`), les autres sous `/nl/`, `/en/`… avec des adresses traduites (`/nl/over-ons/`).
- **Pages** : `accueil`, `services` (devient « La carte » avec `"offer": { "kind": "menu" }`), `a-propos`, `galerie`, `avis`, `contact`, `faq`, `tarifs`, `equipe`, `actualites`. Les pages « Merci » et « Vie privée » sont ajoutées d'office.
- **Horaires** : `"tue": "08:00-12:00, 13:30-18:00"`. Un jour vide veut dire fermé. Le kit les affiche dans chaque langue (« 8 h – 12 h » en français).
- **Boutons** : `"href": "tel"` (appeler), `"booking"` (lien de réservation), `"page:contact"` (une page du site) ou un lien normal.
- **Couleur** : `"colors": { "accent": "#b35730" }`. La couleur du texte des boutons (blanc ou foncé) est choisie automatiquement pour rester lisible.
- **Statut** :
  - `draft` ou `preview` : le site est invisible pour Google ;
  - `live` : le site est indexé, avec `site_url` obligatoire (le domaine du client).

L'exemple complet est dans `clients/exemple-lumen/site.json` (café, français + néerlandais).

## Ce que chaque site reçoit d'office

- **Référencement local** : titre et description par langue, liens entre les versions linguistiques (hreflang), `sitemap.xml`, `robots.txt`, et fiche « entreprise locale » pour Google (adresse, téléphone, horaires).
- **Formulaire de contact sans service externe** : il envoie à `/api/site-form` de ton studio, qui :
  - accepte seulement les adresses connues du projet (domaine, aperçu, site final) ;
  - bloque les robots et limite le site à 20 messages par heure ;
  - envoie le message au client par e-mail (« Répondre » écrit directement au visiteur).
- **Vie privée** : une page générée dans chaque langue (aucun cookie, aucun outil de suivi).
- **Pied de page** : numéro d'entreprise et lien « Site réalisé par Opal Creation Studio ».
- **Accessibilité** : lien d'évitement, menu clavier, contrastes vérifiés, textes alternatifs.

## Livrer au client

L'abonnement est compris dans chaque formule : le site final est hébergé sur le **compte Cloudflare du studio** (projet Pages `ocs-<client>`). Le client garde son domaine (à son nom) et peut télécharger le fichier de son site s'il résilie.
1. Mets `"status": "live"` et `"site_url": "https://son-domaine.be"`, puis relance `build --strict`.
2. Lance `deploy` (connecté au compte du studio), puis relie son domaine au projet `ocs-<client>` dans Cloudflare Pages (onglet « Domaines personnalisés »). C'est à faire une fois par client.
3. Ajoute son domaine dans la fiche du projet, sinon le formulaire refusera les messages.
4. Lance `push <client>` : le contenu passe au studio et le client peut le modifier depuis son espace.

## Publier les modifications

Après la livraison, chaque changement du contenu devient une **publication** : un changement du client que tu as validé dans **Modifications**, un champ rapide (annonce, horaires, disponibilités) publié directement, un bouton **Republier**, **Mettre hors ligne** ou **Remettre en ligne** de la fiche client, ou une date qui tombe (annonce qui commence ou se termine).

- **Avec les secrets GitHub** : le studio lance le workflow `.github/workflows/publish-site.yml`, qui lance `npm run site -- ci <publication>` : `pull`, construction stricte (ou la page « site momentanément indisponible » en mode hors ligne), `deploy` sur le compte du studio, copie téléchargeable envoyée au studio, puis compte rendu. La fiche client montre l'état et le lien vers le journal GitHub. Chaque nuit à 3 h 15 (UTC), le workflow reconstruit les sites dont une date tombe ce jour-là.
- **Sans les secrets (sur ton ordinateur)** : la publication reste « à lancer depuis le PC ». `npm run site -- publish` les termine toutes, une par une.

Un contenu incomplet bloque la publication : elle passe « en échec » dans **Modifications**, avec un bouton **Relancer**.

### Réglages à faire une fois

Dans le dépôt GitHub (Settings → Secrets and variables → Actions) :

| Nom | Type | Valeur |
|---|---|---|
| `OCS_PUBLISH_TOKEN` | secret | Le jeton du studio (`AGENT_TOKEN`) : la publication doit lire le contenu de tous les sites, ce qu'un agent nommé ne peut pas |
| `CLOUDFLARE_API_TOKEN` | secret | Un jeton Cloudflare avec « Cloudflare Pages : Edit » sur le compte du studio |
| `CLOUDFLARE_ACCOUNT_ID` | secret | L'identifiant du compte Cloudflare du studio |
| `OCS_STUDIO` | variable | L'adresse du studio (par défaut `https://opalcreationstudio.com`) |

Côté studio (secrets du projet Cloudflare Pages) :

| Nom | Valeur |
|---|---|
| `GITHUB_DISPATCH_TOKEN` | Un jeton GitHub à droits limités à ce dépôt (« Contents : read and write ») |
| `GITHUB_REPO` | `propriétaire/nom` du dépôt |

La liaison Workers AI (`AI`, dans `wrangler.jsonc`) traduit les textes que le client modifie. En local, une traduction factice (`[nl] texte`) permet de tester.
