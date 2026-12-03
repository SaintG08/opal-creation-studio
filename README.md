# Opal Creation Studio — site vitrine

Site statique construit avec [Astro](https://astro.build). Gratuit à héberger sur Cloudflare Pages.

## Modifier le contenu

**Tous les textes, prix et liens sont dans `src/content/site.json`.**
Le design (`src/pages`, `src/layouts`, `src/styles`) ne contient aucun texte à modifier.
C'est le même principe que pour les sites clients : une IA ou une personne peut changer le contenu sans risquer de casser le design.

## Lancer le site sur l'ordinateur

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:4321

## À compléter avant la mise en ligne

1. **Formulaires** : créer une clé gratuite sur https://web3forms.com avec l'e-mail qui doit recevoir les demandes, puis la coller dans `site.json` → `forms.accessKey`. Sans clé, les formulaires ne s'envoient pas.
2. **Mentions légales** : remplir `brand.legalName`, `brand.address` et `brand.companyNumber` (numéro BCE) dans `site.json`. Ces champs sont surlignés en jaune sur les pages légales tant qu'ils ne sont pas remplis.
3. **E-mail** : `contact@opalcreationstudio.com` ne fonctionnera qu'après avoir créé cette adresse (par exemple avec le routage d'e-mails gratuit de Cloudflare).
4. **Réalisations** : remplacer les « Démo à venir » par les vrais sites de démonstration.

## Mise en ligne (Cloudflare Pages, gratuit)

1. Mettre ce dossier sur GitHub.
2. Sur Cloudflare → Workers & Pages → Créer → Pages → connecter le dépôt.
3. Réglages de build : commande `npm run build`, dossier de sortie `dist`.
4. Ajouter le domaine `opalcreationstudio.com` dans l'onglet « Domaines personnalisés ».

## Secrets de l'espace studio

À mettre dans les secrets du projet Cloudflare Pages (en local : `.dev.vars`, jamais dans Git). Le détail est dans `docs/espaces.md` et `docs/fabrication-sites.md`.

| Nom | Rôle |
|---|---|
| `SITE_URL`, `ADMIN_EMAIL`, `SESSION_SECRET` | Adresse du studio, adresse qui ouvre l'admin, clé des sessions |
| `AGENT_TOKEN` | Jeton du studio pour l'API des agents |
| `RESEND_API_KEY`, `RESEND_FROM` | Envoi des e-mails |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Paiements et abonnements |
| `COMPANY_NAME`, `COMPANY_ADDRESS`, `COMPANY_BCE`, `COMPANY_VAT_NOTE` | Mentions des factures |
| `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPO` | Lancer la publication des sites clients (workflow `publish-site`) |
| `PAGESPEED_KEY` | Mesure de performance (facultatif) |
| `DEV_MODE` | Seulement en local, jamais en production |

Liaisons (`wrangler.jsonc`) : D1 `DB`, R2 `FILES`, Workers AI `AI`. Les secrets du workflow GitHub sont listés dans `docs/fabrication-sites.md`.

## Structure

```
src/content/site.json     ← tout le contenu
src/pages/index.astro     ← page d'accueil
src/pages/modification.astro ← formulaire pour les clients abonnés
src/pages/merci.astro     ← page après envoi d'un formulaire
src/pages/mentions-legales.astro, confidentialite.astro
src/layouts/Layout.astro  ← en-tête, pied de page
src/components/Form.astro ← formulaire (Web3Forms)
src/styles/global.css     ← couleurs et styles communs
src/scripts/opal-scene.ts ← scène 3D de l'accueil (Three.js, chargée seulement si l'appareil le permet)
src/data/demos/*.json     ← contenu des 3 sites de démonstration
public/brand/             ← logos
```
