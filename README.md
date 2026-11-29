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
