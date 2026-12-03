// The client editor (/dashboard/contenu) posts one section here. Notice, hours and availability go online at
// once; the rest waits for the studio (src/lib/contentFlow.ts). Answers with a redirect to the editor, on the
// section, with ?ok= or ?erreur= for the flash message.
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/env';
import { one } from '../../../lib/db';
import { submitChanges } from '../../../lib/contentFlow';
import { formValues } from '../../../lib/editorForm';
import { getContent } from '../../../lib/siteContent';
import { SECTIONS, type SectionId } from '../../../lib/edits';

export const prerender = false;

const NB = ' ';
// readable names of the fields, for the error message
const FIELD: Record<string, string> = {
  text: 'Texte', from: 'Début', to: 'Fin', tone: 'Ton', note: 'Remarque', phone: 'Téléphone', email: 'E-mail', address: 'Adresse',
  maps_url: 'Lien Google Maps', instagram: 'Instagram', facebook: 'Facebook', booking_url: 'Lien de réservation',
  title: 'Titre', label: 'Intitulé', date: 'Date', places: 'Places', name: 'Nom', desc: 'Description', price: 'Prix', time: 'Durée',
  unit: 'Unité', image: 'Photo', image_alt: 'Description de la photo', src: 'Photo', alt: 'Description de la photo',
  hero_title: 'Grand titre', hero_text: 'Texte d\'accueil', about_text: 'Paragraphe', contact_text: 'Texte de contact',
  q: 'Question', a: 'Réponse', author: 'Auteur', rating: 'Note', badge: 'Étiquette', buy_url: 'Lien de paiement',
  mon: 'Lundi', tue: 'Mardi', wed: 'Mercredi', thu: 'Jeudi', fri: 'Vendredi', sat: 'Samedi', sun: 'Dimanche',
  groups: 'Prestations', gallery: 'Galerie', items: 'Liste', section: 'Section',
};
const where = (field: string) => {
  const parts = field.split('.');
  const row = parts.map(Number).filter((n) => Number.isInteger(n)).pop();
  const name = FIELD[[...parts].reverse().find((k) => !/^\d+$/.test(k)) || ''] || '';
  return [name, row !== undefined ? `ligne ${row + 1}` : ''].filter(Boolean).join(', ');
};

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const env = getEnv(locals);
  const session = (locals as any).session;
  if (session?.role !== 'client') return redirect('/login', 303);
  const f = await request.formData();
  const section = String(f.get('section') || '') as SectionId;
  const anchor = section in SECTIONS ? `&s=${section}#${section}` : '';
  const back = (kind: 'ok' | 'erreur', msg: string) => redirect(`/dashboard/contenu?${kind}=${encodeURIComponent(msg)}${anchor}`, 303);
  const p = await one<any>(env, 'SELECT * FROM projects WHERE id = ? AND client_id = ?', String(f.get('project') || ''), session.client_id);
  if (!p) return back('erreur', 'Projet introuvable.');
  if (p.status !== 'livre') return back('erreur', 'Votre contenu se modifie dès la mise en ligne de votre site.');
  if (!(section in SECTIONS)) return back('erreur', 'Cette partie ne se modifie pas ici.');

  const content = await getContent(env, p.id);
  const lang = (Array.isArray(content?.site?.languages) && content!.site.languages[0]) || 'fr';
  const values = formValues(f.entries(), String(f.get('intent') || '') || null);
  const r = await submitChanges(env, p, section, values, lang, Number(f.get('version')));
  if (!r.ok) {
    if (r.conflict) return back('erreur', `Votre contenu a changé entre-temps${NB}: rechargez la page, puis refaites votre modification.`);
    const errs = r.errors || [];
    const first = errs[0];
    const more = errs.length > 1 ? ` (et ${errs.length - 1} autre${errs.length > 2 ? 's' : ''} point${errs.length > 2 ? 's' : ''})` : '';
    return back('erreur', first ? `${where(first.field) ? `${where(first.field)}${NB}: ` : ''}${first.message}${more}` : 'Modification refusée.');
  }
  if (r.published) return back('ok', `C'est enregistré${NB}: en ligne dans quelques minutes.`);
  if (r.pending) return back('ok', `Envoyé au studio${NB}: nous validons sous 48${NB}h ouvrables, vous recevez un e-mail dès que c'est en ligne.`);
  return back('ok', 'Rien n\'a changé.');
};
