// Helpers shared by the sector libraries (scripts/content/*.mjs).

/** French typography: no-break space before : ; ! ? » € % and units, after «. */
export function nb(s) {
  return String(s)
    .replace(/« /g, '« ')
    .replace(/ ([:;!?»])/g, ' $1')
    .replace(/(\d) (€|%|h\b|min\b|km\b|cm\b|m²|jours?\b|ans?\b|personnes?\b)/g, '$1 $2')
    .replace(/ (€|%)/g, ' $1');
}

const LOWER_WORDS = /^(de|du|des|la|le|les|et|à|au|aux|en|d'|l')$/i;

/** "salon de coiffure à Namur" → { trade: "Salon de coiffure", city: "Namur" }. */
export function splitSector(sector) {
  const raw = String(sector || '').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  // "à Namur", "a namur", "in Gent", "te Brugge"; never "à domicile", "à emporter", "sur mesure"
  const m = raw.match(/^(.+?)\s+(?:à|a|in|te)\s+([\p{L}][\p{L}' -]{1,40})$/u);
  const notTown = /^(domicile|emporter|distance|la |l'|volonté|façon|temps|vélo|pied|votre |vos |nos |mon |ma |mes )/i;
  const ok = m && !notTown.test(m[2]);
  const trade = (ok ? m[1] : raw).trim();
  const city = ok ? m[2].trim() : '';
  return { trade: trade ? trade.charAt(0).toUpperCase() + trade.slice(1) : '', city };
}

/** "salon de coiffure" stays lower case in a sentence; acronyms are kept. */
export const lower = (s) => String(s || '').split(' ').map((w, i) => (i === 0 && !/^[A-Z]{2,}/.test(w) ? w.charAt(0).toLowerCase() + w.slice(1) : w)).join(' ');

/** Title-case a town typed in lower case ("woluwe-saint-lambert" → "Woluwe-Saint-Lambert"). */
export const town = (s) => String(s || '').trim().split(/([ -])/).map((w) => (LOWER_WORDS.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join('');

/** The context every library receives. */
export function context({ company, sector, city, features = [], plan = 'quartz', person = '' }) {
  const parts = splitSector(sector);
  const c = town(city || parts.city);
  const trade = parts.trade || 'Entreprise locale';
  return {
    company: company || 'Votre entreprise',
    trade,
    tradeLower: lower(trade),
    city: c,
    at: c ? ` à ${c}` : '',
    near: c ? `à ${c} et alentour` : 'près de chez vous',
    plan,
    diamant: plan === 'diamant',
    person: String(person || '').trim(),
    booking: features.some((f) => /réserv|rendez-vous|rdv/i.test(f)),
    whatsapp: features.some((f) => /whatsapp/i.test(f)),
  };
}

/** A service sheet (fiche): its own page under services/<slug>. */
export const fiche = (slug, name, desc, text, points, extra = {}) => ({ name, desc, slug, text, points, ...extra });
