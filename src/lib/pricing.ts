// The offer (amounts in cents). The server always recomputes prices.
// Step 1: the website, paid once (free preview, then 50 % deposit and 50 % at launch).
// Step 2 (optional): the Tranquillité subscription, one single price for every client.
export const PLANS = {
  quartz: {
    name: 'Quartz', label: 'Essentiel', site: 49000, maxPages: 3, recommended: false,
    pitch: 'Un site vitrine net et rapide, pour être trouvé et contacté.',
    features: ['1 à 3 pages', 'Design responsive haute qualité', 'Formulaire de contact', 'SEO technique de base', '6 langues incluses'],
  },
  opale: {
    name: 'Opale', label: 'Business', site: 99000, maxPages: 7, recommended: true,
    pitch: 'Un site sur mesure pensé pour transformer les visites en clients.',
    features: ['Jusqu\'à 7 pages', 'Design sur mesure haute conversion', 'Espace d\'administration simple pour vous', 'Prise de rendez-vous et WhatsApp intégrés', '6 langues incluses'],
  },
  diamant: {
    name: 'Diamant', label: 'Premium sur mesure', site: 169000, maxPages: 15, recommended: false,
    pitch: 'Une plateforme complète, rédigée et animée pour vendre.',
    features: ['Architecture complète, jusqu\'à 15 pages', 'Textes commerciaux rédigés sur mesure', 'Animations avancées au défilement', 'Espace client et administration complets', 'SEO local poussé', '6 langues incluses'],
  },
} as const;
export type PlanId = keyof typeof PLANS;
export const isPlan = (p: string): p is PlanId => p in PLANS;

export const SUBSCRIPTION = {
  name: 'Tranquillité', monthly: 10000,
  pitch: 'Vous êtes propriétaire de votre site. Avec Tranquillité, nous nous occupons de tout le reste.',
  features: ['Hébergement haute vitesse', 'Certificat SSL', 'Nom de domaine (à votre nom)', 'Sauvegardes quotidiennes', 'Mises à jour techniques', 'Modifications illimitées sous 24 h'],
};

export const THEMES = [
  { id: 'lumen', name: 'Lumen', mood: 'Chaleureux', for: 'café, restaurant, boulangerie', demo: '/demos/cafe' },
  { id: 'nacre', name: 'Nacre', mood: 'Élégant', for: 'coiffure, beauté, bien-être', demo: '/demos/coiffure' },
  { id: 'chene', name: 'Chêne', mood: 'Brut et solide', for: 'artisans, bâtiment', demo: '/demos/artisan' },
];

export const PAGE_OPTIONS = ['Accueil', 'Services ou carte', 'À propos', 'Galerie', 'Avis clients', 'Contact', 'FAQ', 'Tarifs', 'Équipe', 'Actualités'];
export const FEATURE_OPTIONS = ['Prise de rendez-vous en ligne', 'Bouton WhatsApp', 'Menu ou carte des prix', 'Galerie avancée', 'Fiche Google optimisée', 'Boutique en ligne (Diamant)'];
export const LANG_OPTIONS = ['Français', 'Nederlands', 'English', 'Español', 'Português', 'Italiano'];
export const DEADLINES = ['Pas pressé', 'Dans le mois', 'Dans 2 à 3 mois', 'Date précise (dans votre message)'];

export const EXTRA_CORRECTION = 6000; // 60 € per extra correction round
export const FREE_CORRECTIONS = 2;
export const FREE_PREVIEW_CHANGES = 2;

export const sitePrice = (plan: PlanId) => PLANS[plan].site;
export const deposit = (site: number) => Math.round(site / 2);
export const balance = (site: number) => site - deposit(site);

export const euro = (cents: number) =>
  (cents / 100).toLocaleString('fr-BE', { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 });
