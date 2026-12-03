// The offer (amounts in cents). The server always recomputes prices.
// Step 1: the website, paid once (free preview, then 50 % deposit and 50 % at launch).
// Step 2 (mandatory from launch): the Tranquillité subscription of the plan, paid monthly or yearly.
export const PLANS = {
  quartz: {
    name: 'Quartz', label: 'Essentiel', site: 49000, maxPages: 3, recommended: false, badge: '',
    pitch: 'Un site vitrine net et rapide, pour être trouvé et contacté.',
    features: ['1 à 3 pages', 'Design responsive haute qualité', 'Formulaire de contact', 'SEO technique de base', '6 langues incluses'],
  },
  opale: {
    name: 'Opale', label: 'Business', site: 99000, maxPages: 7, recommended: true, badge: 'Le plus choisi',
    pitch: 'Un site sur mesure pensé pour transformer les visites en clients.',
    features: ['Jusqu\'à 7 pages', 'Design sur mesure haute conversion', 'Vous modifiez prix, horaires et photos en ligne', 'Prise de rendez-vous et WhatsApp intégrés', '6 langues incluses'],
  },
  diamant: {
    name: 'Diamant', label: 'Premium sur mesure', site: 169000, maxPages: 15, recommended: false, badge: 'Entrée 3D signature',
    pitch: 'Une plateforme complète, rédigée et animée pour vendre.',
    features: ['Architecture complète, jusqu\'à 15 pages', 'Textes commerciaux rédigés sur mesure', 'Entrée 3D signature en brume', 'Animations avancées au défilement', 'Vous modifiez tout votre contenu en ligne', 'SEO local poussé', '6 langues incluses'],
  },
} as const;
export type PlanId = keyof typeof PLANS;
export const isPlan = (p: string): p is PlanId => p in PLANS;

/** What every subscription includes, whatever the plan. Prices are in SUBSCRIPTIONS. */
export const SUBSCRIPTION = {
  name: 'Tranquillité',
  pitch: 'Votre site reste en ligne, à jour et suivi. Vous modifiez l\'essentiel vous-même, nous faisons le reste.',
  features: ['Hébergement haute vitesse', 'Certificat SSL', 'Nom de domaine à votre nom', 'Sauvegardes quotidiennes', 'Mises à jour techniques'],
};

export type Billing = 'mois' | 'an';
export const BILLINGS: readonly Billing[] = Object.freeze(['mois', 'an'] as Billing[]);
export const isBilling = (v: unknown): v is Billing => v === 'mois' || v === 'an';
export const BILLING_LABEL: Record<Billing, string> = { mois: 'par mois', an: 'par an' };
export const BILLING_SHORT: Record<Billing, string> = { mois: 'mois', an: 'an' };

/**
 * The subscription of each plan (amounts in cents). Yearly = 10 months (2 months free).
 * self: what the client edits alone in « Modifier mon contenu »; studio: what the studio does on request.
 */
export const SUBSCRIPTIONS: Record<PlanId, { monthly: number; yearly: number; self: string[]; studio: string[]; newPagesPerQuarter: number }> = {
  quartz: {
    monthly: 4900, yearly: 49000, newPagesPerQuarter: 0,
    self: ['Annonce', 'Horaires', 'Coordonnées'],
    studio: ['Textes et photos'],
  },
  opale: {
    monthly: 9900, yearly: 99000, newPagesPerQuarter: 0,
    self: ['Annonce', 'Horaires', 'Coordonnées', 'Disponibilités', 'Prestations et prix', 'Actualités', 'Photos', 'Textes principaux'],
    studio: ['Textes et photos', 'Nouvelles sections', 'Petites retouches de mise en page'],
  },
  diamant: {
    monthly: 15000, yearly: 150000, newPagesPerQuarter: 1,
    self: ['Annonce', 'Horaires', 'Coordonnées', 'Disponibilités', 'Prestations et prix', 'Actualités', 'Photos', 'Textes principaux', 'FAQ', 'Avis', 'Boutique'],
    studio: ['Textes et photos', 'Nouvelles sections', 'Retouches de mise en page', 'Une nouvelle page par trimestre', 'Animations'],
  },
};
/** « annonce, horaires, coordonnées » : what the client edits, as words inside a sentence (acronyms kept). */
export const selfSentence = (plan: PlanId) =>
  SUBSCRIPTIONS[plan].self.map((w) => (w === w.toUpperCase() ? w : w.charAt(0).toLowerCase() + w.slice(1))).join(', ');
/** The studio's promise for requests, the same for every plan. */
export const STUDIO_DELAY = 'Une demande à la fois, traitée sous 48 h ouvrables';

export const subscriptionPrice = (plan: PlanId, billing: Billing) =>
  billing === 'an' ? SUBSCRIPTIONS[plan].yearly : SUBSCRIPTIONS[plan].monthly;
/** What a subscription brings per month (a yearly one counts for a twelfth). */
export const monthlyEquivalent = (plan: PlanId, billing: Billing) =>
  billing === 'an' ? Math.round(SUBSCRIPTIONS[plan].yearly / 12) : SUBSCRIPTIONS[plan].monthly;

const PLAN_ORDER: PlanId[] = ['quartz', 'opale', 'diamant'];
/** Moving up a plan: the client pays the difference of the site prices. Null when it is not a move up. */
export function upgradeQuote(from: PlanId, to: PlanId): { site: number } | null {
  if (PLAN_ORDER.indexOf(to) <= PLAN_ORDER.indexOf(from)) return null;
  return { site: PLANS[to].site - PLANS[from].site };
}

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
