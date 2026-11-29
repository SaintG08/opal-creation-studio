// The three trades of the home page's "your site builds itself" scene.
// Texts, photos and colours come from the three demo sites (fictional businesses, see /demos/*).
export type Trade = {
  id: 'cafe' | 'coiffure' | 'artisan';
  label: string;          // picker label
  examples: string;       // picker sub-line
  metier: string;         // prefilled in /commander
  demo: string;           // full demo site
  domain: string;
  brand: string;
  nav: [string, string, string];
  kicker: string;
  titles: Record<'fr' | 'nl' | 'en' | 'es' | 'pt' | 'it', string>;
  text: string;
  button: string;
  image: string;
  imageAlt: string;
  items: { name: string; meta: string }[];
  theme: { bg: string; bg2: string; ink: string; muted: string; accent: string; accentInk: string; font: string; weight: number };
};

export const LANGS = ['fr', 'nl', 'en', 'es', 'pt', 'it'] as const;

export const TRADES: Trade[] = [
  {
    id: 'cafe', label: 'Café, restaurant', examples: 'Brunch, boulangerie, traiteur', metier: 'Café, restaurant',
    demo: '/demos/cafe', domain: 'maison-lumen.be', brand: 'Maison Lumen',
    nav: ['La carte', 'Horaires', 'Nous trouver'], kicker: 'Ixelles · depuis 2019',
    titles: {
      fr: 'Le brunch qui donne envie de se lever le dimanche.',
      nl: 'De brunch waarvoor je op zondag graag opstaat.',
      en: 'The brunch worth getting up for on a Sunday.',
      es: 'El brunch que te hace levantarte el domingo.',
      pt: 'O brunch que dá vontade de acordar ao domingo.',
      it: 'Il brunch per cui vale la pena alzarsi la domenica.',
    },
    text: 'Café de spécialité, pâtisseries faites chaque matin et produits de petits producteurs belges.',
    button: 'Réserver une table', image: '/img/demos/cafe/hero-sm.webp',
    imageAlt: 'Table de brunch avec croissants, œufs et cafés vue du dessus',
    items: [{ name: 'Toast avocat & œuf poché', meta: '14,50 €' }, { name: 'Œufs Bénédicte', meta: '15,00 €' }, { name: 'Pancakes du dimanche', meta: '12,50 €' }],
    theme: { bg: '#fbf7f0', bg2: '#f3eadc', ink: '#2e2019', muted: '#6f5b4c', accent: '#b4572f', accentInk: '#ffffff', font: '"Fraunces", Georgia, serif', weight: 600 },
  },
  {
    id: 'coiffure', label: 'Coiffure, beauté', examples: 'Salon, onglerie, barbier', metier: 'Coiffure, beauté',
    demo: '/demos/coiffure', domain: 'atelier-nacre.be', brand: 'Atelier Nacre',
    nav: ['Prestations', 'Le salon', 'Rendez-vous'], kicker: 'Salon de coiffure · Saint-Gilles',
    titles: {
      fr: 'Des cheveux qui vous ressemblent.',
      nl: 'Haar dat bij u past.',
      en: 'Hair that looks like you.',
      es: 'Un cabello que se parece a ti.',
      pt: 'Cabelo com a sua cara.',
      it: 'Capelli che ti somigliano.',
    },
    text: 'Coupes sur mesure, couleurs végétales et balayages tout en douceur, dans un salon calme.',
    button: 'Prendre rendez-vous', image: '/img/demos/coiffure/hero-sm.webp',
    imageAlt: 'Intérieur lumineux du salon avec miroir rond et produits de soin',
    items: [{ name: 'Coupe & brushing', meta: '58 €' }, { name: 'Couleur végétale', meta: 'dès 65 €' }, { name: 'Balayage', meta: 'dès 120 €' }],
    theme: { bg: '#fdfaf7', bg2: '#f4e8e2', ink: '#1f2a25', muted: '#5f5c57', accent: '#24382f', accentInk: '#f6ece7', font: '"Cormorant Garamond", Georgia, serif', weight: 600 },
  },
  {
    id: 'artisan', label: 'Artisan, bâtiment', examples: 'Menuisier, plombier, peintre', metier: 'Artisan, bâtiment',
    demo: '/demos/artisan', domain: 'chene-clair.be', brand: 'Chêne Clair',
    nav: ['Réalisations', 'Méthode', 'Devis'], kicker: 'Menuisier à Bruxelles',
    titles: {
      fr: 'Du bois massif, fait sur mesure pour votre maison.',
      nl: 'Massief hout, op maat gemaakt voor uw huis.',
      en: 'Solid wood, made to measure for your home.',
      es: 'Madera maciza, hecha a medida para su casa.',
      pt: 'Madeira maciça, feita à medida para a sua casa.',
      it: 'Legno massello, fatto su misura per la vostra casa.',
    },
    text: 'Cuisines, escaliers et dressings fabriqués dans notre atelier à Forest, puis posés chez vous.',
    button: 'Demander un devis', image: '/img/demos/artisan/hero-sm.webp',
    imageAlt: 'Cuisine en bois massif avec îlot central',
    items: [{ name: 'Cuisines', meta: 'Au centimètre près' }, { name: 'Escaliers', meta: 'Droits ou suspendus' }, { name: 'Dressings', meta: 'Chaque recoin utilisé' }],
    theme: { bg: '#f3f0e8', bg2: '#e6e0d3', ink: '#1c1d1b', muted: '#56544e', accent: '#9a5826', accentInk: '#ffffff', font: '"Archivo", Arial, sans-serif', weight: 800 },
  },
];
