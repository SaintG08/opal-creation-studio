# La plateforme : accueil, espace client, espace admin

Version du 3 décembre 2026 (offre v4, abonnement compris dans chaque formule).

## L'offre

| Étape | Quoi | Prix |
|---|---|---|
| 1. Le site (paiement unique) | **Quartz** (Essentiel) : 1 à 3 pages, design responsive, formulaire, SEO technique | 490 € |
| | **Opale** (Business, recommandé) : jusqu'à 7 pages, design sur mesure, administration simple, rendez-vous et WhatsApp | 990 € |
| | **Diamant** (Premium) : jusqu'à 15 pages, textes commerciaux, animations avancées, espace client et admin complets, SEO local poussé | 1 690 € |
| 2. Abonnement Tranquillité (compris, démarre à la mise en ligne) | Hébergement, SSL, domaine (au nom du client), sauvegardes, mises à jour. Le client modifie lui-même une partie de son site ; le studio fait le reste, une demande à la fois, sous 48 h ouvrables | Quartz 49 €, Opale 99 €, Diamant 150 € par mois (ou 490 €, 990 €, 1 500 € par an) |

Les 6 langues sont incluses dans chaque pack. Le parcours : aperçu gratuit, puis 50 % d'acompte, puis 50 % de solde avant la mise en ligne.
Les prix et ce que chaque abonnement permet sont définis à un seul endroit : `src/lib/pricing.ts` (`PLANS`, `SUBSCRIPTIONS`).

Ce que le client modifie lui-même : Quartz, l'annonce, les horaires et les coordonnées ; Opale, en plus les disponibilités, les prestations et prix, les actualités, les photos et les textes principaux ; Diamant, en plus la FAQ, les avis et la boutique. L'annonce, les horaires et les disponibilités partent en ligne tout de suite ; le reste attend la validation du studio. Diamant compte une nouvelle page incluse par trimestre.

Impayé : Stripe relance ; après 14 jours, la fiche client affiche « à mettre hors ligne ». Résiliation : le site reste en ligne jusqu'à la fin de la période payée, puis passe hors ligne ; le client peut télécharger son site pendant 90 jours et demander le transfert de son domaine.

## Les adresses

| Adresse | Contenu |
|---|---|
| `/` | Accueil « niveau Diamant » : pierre d'opale en 3D, le visiteur choisit son métier et voit son site se construire au défilement, les 3 packs, Tranquillité, FAQ. Le métier choisi est prérempli dans `/commander` |
| `/commander` | Choix du pack et de l'option, style, pages, langues, projet. Crée le compte du client (code par e-mail) |
| `/login` | Connexion unique par code. L'adresse `ADMIN_EMAIL` ouvre l'admin, celle d'un client ouvre son tableau de bord |
| `/dashboard` | Client : étape du projet (4 étapes), ce qu'il doit faire, son site et ses accès, Tranquillité, son achat |
| `/dashboard/projet` | Client : sa commande, ses fichiers, son nom de domaine, signaler un problème |
| `/dashboard/factures` | Client : achat initial, paiements et reçus, abonnement (résilier, reprendre), changer de formule, télécharger son site et demander le transfert du domaine après la résiliation |
| `/dashboard/contenu` | Client : modifier son contenu (les sections permises par sa formule), suivre ses changements envoyés |
| `/dashboard/demandes` | Client abonné : ce que le studio fait pour sa formule, envoyer une demande, suivre son statut (En attente, En cours, En vérification, Terminé, Hors formule) ; Diamant voit son compteur de nouvelles pages |
| `/admin` | Ventes (paiement unique), revenu mensuel récurrent, graphique sur 6 mois, pipeline, paiements attendus, activité |
| `/admin/production` | À valider (demandes, aperçus, sites, mises en ligne) et travail en cours (planche d'aperçu, résultat à la main) |
| `/admin/clients` | Tous les projets, filtres, recherche. La fiche d'un client : statut, paiements (marquer payé, relancer), Tranquillité (activer, désactiver, jours d'impayé), publication du site (version, mettre hors ligne, remettre en ligne, republier), accès au site livré, **brief de production** à copier dans Claude Code |
| `/admin/demandes` | La file des modifications des abonnés ; « Nouvelle page » (Diamant) ou « Hors formule » cadre une demande ; « Marquer comme traitée » prévient le client |
| `/admin/modifications` | Les changements de contenu des clients : à valider (avant / après, corriger puis publier, refuser), publiés directement (annuler), publications en échec (relancer) |
| `/admin/factures` | Tous les paiements, reçus `OCS-année-n` |
| `/admin/messages` | Questions du site, problèmes signalés, nouveaux comptes ; réponse par e-mail |

Les anciennes adresses (`/espace`, `/demarrer`, `/admin/connexion`…) redirigent vers les nouvelles.

## Le design

- `src/styles/ui.css` : Tailwind 4, les couleurs du logo (encre `#2B2F45`, gris de la pierre, pastels en aplats), police Geist, bordures de 1 px, surfaces à reflet (ombres teintées, liseré clair). Les couleurs de l'opale n'apparaissent que comme matière : la pierre 3D et une ligne de 1 à 2 px (`.opal-line`, `.opal-fill`).
- `src/layouts/Site.astro` : pages publiques ; `src/layouts/Console.astro` : tableau de bord et admin (ligne d'opale en haut, page active en relief, entrée en fondu).
- Icônes Lucide.
- **Accueil** (`src/pages/index.astro`) : fait avec la skill ScrollCraft. Le moteur de défilement est dans `public/sc/` (licence MIT, ne pas le modifier), la pierre 3D dans `src/scripts/geode.ts` (three.js, chargée après l'affichage, le logo SVG reste si l'appareil n'a pas la 3D), les trois métiers dans `src/data/home-trades.ts`. Le brief, les captures de vérification et le registre sont dans `scrollcraft/`.
- Les e-mails reprennent la même identité (`src/lib/email.ts`).

## Tester sur ton ordinateur

- `npm run dev` puis http://localhost:4321. `.dev.vars` contient `DEV_MODE=1` : les codes de connexion s'affichent à l'écran et les paiements sont simulés.
- Admin : se connecter sur `/login` avec l'adresse `ADMIN_EMAIL` de `.dev.vars`.
- `/admin` › « Générer la démo » : 32 clients fictifs (`@demo.opal.test`) pour voir les graphiques ; « Effacer la démo » les retire.
- Version production : `npm run build` puis `npm run preview:prod` (port 4322). La liaison Workers AI passe toujours par Cloudflare : lance `npx wrangler login` une fois avant, sinon le serveur refuse de démarrer.

## Passer en réel (à faire par toi)

1. **Resend** : vérifier le domaine, puis `RESEND_API_KEY` et `RESEND_FROM`.
2. **Stripe** : clés de test, puis webhook vers `/api/stripe/webhook` avec `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed` et `customer.subscription.deleted`, puis `STRIPE_WEBHOOK_SECRET`.
3. **Cloudflare** : base D1 `opal-studio`, bucket R2 `opal-studio-files`, secrets du projet Pages. Ne jamais mettre `DEV_MODE` en production.
4. **Ton statut** : `COMPANY_NAME`, `COMPANY_ADDRESS`, `COMPANY_BCE`. Les reçus deviennent alors des factures, et les mentions légales et les CGV (à faire relire) se complètent.

## Fabriquer les sites

Voir `docs/fabrication-sites.md` (le kit `client-kit/`, `npm run site -- init | build | deploy | submit`, puis `pull | push | publish` après la livraison). Le brief de production de chaque fiche client donne toutes les commandes.
