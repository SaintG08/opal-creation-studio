// How the studio reads a client's content change in /admin/modifications: a plain label per change path,
// which values are photos (shown as thumbnails), and the founder's corrections before publishing.
// Pure functions, tested in tests/changeView.test.ts.
import type { Change } from './edits.ts';

const ROOT: Record<string, string> = {
  notice: 'Annonce', hours: 'Horaires', brand: 'Coordonnées', contact: 'Coordonnées', availability: 'Disponibilités',
  offer: 'Prestations', prices: 'Tarifs', news: 'Actualités', hero: 'Accueil', about: 'À propos', gallery: 'Galerie',
  faq: 'FAQ', reviews: 'Avis', shop: 'Boutique',
};
const FIELD: Record<string, string> = {
  title: 'titre', text: 'texte', name: 'nom', price: 'prix', desc: 'description', time: 'durée', date: 'date',
  places: 'places', full: 'complet', label: 'intitulé', image: 'photo', src: 'photo', alt: 'description de la photo',
  image_alt: 'description de la photo', q: 'question', a: 'réponse', author: 'auteur', rating: 'note',
  phone: 'téléphone', email: 'e-mail', address: 'adresse', maps_url: 'lien Maps', instagram: 'Instagram',
  facebook: 'Facebook', booking_url: 'lien de réservation', buy_url: 'lien d\'achat', badge: 'badge', unit: 'unité',
  mon: 'lundi', tue: 'mardi', wed: 'mercredi', thu: 'jeudi', fri: 'vendredi', sat: 'samedi', sun: 'dimanche',
  note: 'remarque', from: 'du', to: 'au', tone: 'ton',
};
// list names followed by an index: « groups.0 » is « groupe 1 »
const LIST: Record<string, string> = { groups: 'groupe', items: 'élément', images: 'photo' };
const LANG = /^[a-z]{2}$/;
const INDEX = /^\d+$/;

/** « offer.groups.0.items.2.price » → « Prestations · groupe 1 · élément 3 · prix ». */
export function changeLabel(path: string): string {
  const seg = path.split('.');
  const parts: string[] = [ROOT[seg[0]] ?? seg[0]];
  let lang = '';
  for (let i = 1; i < seg.length; i++) {
    const s = seg[i];
    const next = seg[i + 1];
    if (LIST[s] && next !== undefined && INDEX.test(next)) { parts.push(`${LIST[s]} ${Number(next) + 1}`); i++; continue; }
    if (INDEX.test(s)) { parts.push(`n°${Number(s) + 1}`); continue; }
    if (i === seg.length - 1 && i > 1 && LANG.test(s) && !FIELD[s]) { lang = s; continue; }
    parts.push(FIELD[s] ?? s);
  }
  return parts.join(' · ') + (lang ? ` (${lang})` : '');
}

/** The value at this path is a photo name (shown as a thumbnail). */
export const isPhotoPath = (path: string) => /(^|\.)(image|src)$/.test(path);

/** The founder can correct this value in place: a text or a number. Whole items, removals, booleans: no. */
export const isEditable = (v: unknown) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

/** The changes with the founder's corrections (by change index). A number stays a number. */
export function applyEdits(changes: Change[], edits: Record<number, string>): Change[] {
  return changes.map((c, i) => {
    const raw = edits[i];
    if (raw === undefined || !isEditable(c.after)) return c;
    const text = String(raw).trim().slice(0, 5000);
    if (typeof c.after === 'number') {
      const n = Number(text.replace(',', '.'));
      if (!text || !Number.isFinite(n)) throw new Error(`${changeLabel(c.path)} : un nombre est attendu.`);
      return { ...c, after: n };
    }
    return { ...c, after: text };
  });
}
