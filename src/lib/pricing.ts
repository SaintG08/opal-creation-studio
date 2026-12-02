// The offer (amounts in cents). The server always recomputes prices.
// Step 1: the website, paid once (free preview, then 50 % deposit and 50 % at launch).
// Step 2 (optional): the Tranquillité subscription, one single price for every client.
export const PLANS = {
  quartz: {
    name: 'Quartz', label: 'Essentiel', site: 49000, maxPages: 3, recommended: false, badge: '',
    pitch: 'Un site vitrine net et rapide, pour être trouvé et contacté.',
    features: ['1 à 3 pages', 'Design responsive haute qualité', 'Formulaire de contact', 'SEO technique de base', '6 langues incluses'],
  },
  opale: {
    name: 'Opale', label: 'Business', site: 99000, maxPages: 7, recommended: true, badge: 'Le plus choisi',
    pitch: 'Un site sur mesure pensé pour transformer les visites en clients.',
    features: ['Jusqu\'à 7 pages', 'Design sur mesure haute conversion', 'Espace d\'administration simple pour vous', 'Prise de rendez-vous et WhatsApp intégrés', '6 langues incluses'],
  },
  diamant: {
    name: 'Diamant', label: 'Premium sur mesure', site: 169000, maxPages: 15, recommended: false, badge: 'Entrée 3D signature',
    pitch: 'Une plateforme complète, rédigée et animée pour vendre.',
    features: ['Architecture complète, jusqu\'à 15 pages', 'Textes commerciaux rédigés sur mesure', 'Entrée 3D signature en brume', 'Animations avancées au défilement', 'Espace client et administration complets', 'SEO local poussé', '6 langues incluses'],
  },
} as const;
export type PlanId = keyof typeof PLANS;
export const isPlan = (p: string): p is PlanId => p in PLANS;

export const SUBSCRIPTION = {
  name: 'Tranquillité', monthly: 10000,
  pitch: 'Vous êtes propriétaire de votre site. Avec Tranquillité, nous nous occupons de tout le reste.',
  features: ['Hébergement haute vitesse', 'Certificat SSL', 'Nom de domaine (à votre nom)', 'Sauvegardes quotidiennes', 'Mises à jour techniques', 'Modifications illimitées sous 24 h'],
};

// The four themes of the client sites. `demo` is the live demo built by the generator (public/realisations/).
// `look` holds the theme's own colours (client-kit/src/themes/*/theme.css): the configurator's mini preview
// and the default values of the two colour pickers.
export const THEMES = [
  { id: 'lumen', name: 'Lumen', mood: 'Chaleureux', for: 'café, restaurant, boulangerie', demo: '/realisations/exemple-lumen/',
    look: { bg: '#fbf7f0', bg2: '#f6efe4', ink: '#2e2019', accent: '#b35730', accent2: '#a14d29' } },
  { id: 'nacre', name: 'Nacre', mood: 'Élégant', for: 'coiffure, beauté, bien-être', demo: '/realisations/exemple-nacre/',
    look: { bg: '#fdfaf7', bg2: '#f6ece7', ink: '#1f2a25', accent: '#24382f', accent2: '#7a5a36' } },
  { id: 'chene', name: 'Chêne', mood: 'Brut et solide', for: 'artisans, bâtiment', demo: '/realisations/exemple-chene/',
    look: { bg: '#f3f0e8', bg2: '#e8e3d8', ink: '#1c1d1b', accent: '#a2602a', accent2: '#d79a5b' } },
  { id: 'canopee', name: 'Canopée', mood: 'Éco-futuriste lumineux', for: 'projets durables, santé, conseil, tous métiers', demo: '/realisations/exemple-chene/',
    look: { bg: '#f6f8f4', bg2: '#e3efe6', ink: '#1d2b25', accent: '#2f6b4f', accent2: '#79c2d4' } },
];

// Structure of the site (configurator step 3). The ids match HERO_OPTIONS, SHAPE_OPTIONS and MOOD_OPTIONS
// of src/lib/order.ts. Quartz keeps the theme's defaults; Opale and Diamant choose.
export const HEROES = [
  { id: 'split', name: 'Partagé', hint: "Le texte d'un côté, la photo de l'autre" },
  { id: 'bleed', name: 'Pleine image', hint: 'Une grande photo, le titre posé dessus' },
  { id: 'center', name: 'Centré', hint: 'Le titre au centre, la photo en dessous' },
] as const;
export const SHAPES = [
  { id: 'square', name: 'Nets', hint: 'Angles droits, allure architecturale' },
  { id: 'soft', name: 'Adoucis', hint: 'Angles légèrement arrondis' },
  { id: 'round', name: 'Arrondis', hint: 'Formes douces, boutons en pilule' },
] as const;
export const MOODS = [
  { id: 'calme', name: 'Calme', hint: 'Des transitions discrètes' },
  { id: 'vive', name: 'Vive', hint: 'Plus de mouvement au défilement' },
] as const;

// Accueil and Contact are always part of the site (src/lib/order.ts ALWAYS_PAGES). Boutique is for Diamant only.
export const PAGE_OPTIONS = ['Accueil', 'Services ou carte', 'À propos', 'Galerie', 'Avis clients', 'Contact', 'FAQ', 'Tarifs', 'Équipe', 'Actualités', 'Boutique'];
export const FEATURE_OPTIONS = ['Réservation ou rendez-vous en ligne', 'Bouton WhatsApp', 'Menu ou carte des prix', 'Galerie avancée', 'Fiche Google optimisée'];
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
