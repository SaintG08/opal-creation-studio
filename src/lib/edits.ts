// What a client may change in their own site content, by plan, and how a form becomes a list of changes.
// Pure functions, no database: the editor (/dashboard/contenu) shows readSection(), posts the values back, and
// buildChangeset() turns them into { path, before, after } changes against the content they were read from.
// Only the fields each section builds can change: whatever else the browser sends is ignored.
import type { PlanId } from './pricing.ts';
import { DAY_KEY } from '../../shared/dated.ts';

export type SectionId = 'notice' | 'hours' | 'contact' | 'availability' | 'offer' | 'news' | 'photos' | 'texts' | 'faq' | 'reviews' | 'shop';

const ALL: PlanId[] = ['quartz', 'opale', 'diamant'];
const OD: PlanId[] = ['opale', 'diamant'];
const D: PlanId[] = ['diamant'];

/** fast: published at once (the founder is only told); the others wait for the studio's validation. */
export const SECTIONS: Record<SectionId, { label: string; plans: PlanId[]; fast: boolean }> = {
  notice: { label: 'Annonce', plans: ALL, fast: true },
  hours: { label: 'Horaires', plans: ALL, fast: true },
  contact: { label: 'Coordonnées', plans: ALL, fast: false },
  availability: { label: 'Disponibilités', plans: OD, fast: true },
  offer: { label: 'Prestations et prix', plans: OD, fast: false },
  news: { label: 'Actualités', plans: OD, fast: false },
  photos: { label: 'Photos', plans: OD, fast: false },
  texts: { label: 'Textes principaux', plans: OD, fast: false },
  faq: { label: 'FAQ', plans: D, fast: false },
  reviews: { label: 'Avis', plans: D, fast: false },
  shop: { label: 'Boutique', plans: D, fast: false },
};

export const sectionsFor = (plan: PlanId): SectionId[] =>
  (Object.keys(SECTIONS) as SectionId[]).filter((s) => SECTIONS[s].plans.includes(plan));

export const LIMITS = {
  title: 90, short: 280, paragraph: 900,
  items: { offer: 40, gallery: 60, shop: 20, news: 30, faq: 30, reviews: 30, availability: 40 },
};

export type Change = { path: string; before: unknown; after: unknown };
type Errors = { field: string; message: string }[];

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const HOURS = /^\d{1,2}:\d{2}-\d{1,2}:\d{2}(,\s*\d{1,2}:\d{2}-\d{1,2}:\d{2})*$/;
const PHONE = /^[+0-9 ().-]{6,20}$/;
const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/;
const URL_HTTPS = /^https:\/\/[^\s<>"]{3,300}$/;
const STRIPE = /^https:\/\/buy\.stripe\.com\/[^\s<>"]{1,200}$/;
const PHOTO_REF = /^[a-z0-9][a-z0-9-]{0,60}$/;
const TONES = ['info', 'fermeture', 'promotion'];

// ---------- small helpers

const isPlain = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
/** the text of a value in one language ('' when missing) */
const read = (v: unknown, lang: string) => (typeof v === 'string' ? v : isPlain(v) && typeof v[lang] === 'string' ? v[lang] : '');

function clean<T extends Record<string, any>>(o: T): T {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isPlain(a) && isPlain(b)) {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
  }
  return false;
}

const join = (path: string, k: string | number) => (path ? `${path}.${k}` : String(k));

function diff(a: unknown, b: unknown, path: string, out: Change[]) {
  if (same(a, b)) return;
  if (isPlain(a) && isPlain(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], join(path, k), out);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    a.forEach((x, i) => diff(x, b[i], join(path, i), out));
    return;
  }
  out.push({ path, before: a === undefined ? undefined : structuredClone(a), after: b === undefined ? undefined : structuredClone(b) });
}

// ---------- reading: the form values, in the main language

/** The form's initial values for one section, texts in `lang`. List items carry `ref`, their index in the content. */
export function readSection(site: any, section: SectionId, lang: string): Record<string, unknown> {
  const r = (v: unknown) => read(v, lang);
  switch (section) {
    case 'notice': {
      const n = site?.notice || {};
      return { text: r(n.text), from: n.from || '', to: n.to || '', tone: TONES.includes(n.tone) ? n.tone : 'info' };
    }
    case 'hours': {
      const h = site?.hours || {};
      return { ...Object.fromEntries(DAYS.map((d) => [d, typeof h[d] === 'string' ? h[d] : ''])), note: r(h.note) };
    }
    case 'contact': {
      const b = site?.brand || {};
      return Object.fromEntries(['phone', 'email', 'address', 'maps_url', 'instagram', 'facebook', 'booking_url'].map((k) => [k, typeof b[k] === 'string' ? b[k] : '']));
    }
    case 'availability': {
      const a = site?.availability || {};
      return { title: r(a.title), items: arr(a.items).map((it, i) => ({ ref: i, label: r(it.label), date: it.date || '', places: it.places ?? '', full: !!it.full })) };
    }
    case 'offer':
      return {
        groups: arr(site?.offer?.groups).map((g) => ({
          name: r(g.name),
          items: arr(g.items).map((it, i) => ({ ref: i, name: r(it.name), desc: r(it.desc), price: r(it.price), time: r(it.time) })),
        })),
        prices: arr(site?.prices?.items).map((p, i) => ({ ref: i, name: r(p.name), price: r(p.price), unit: r(p.unit), text: r(p.text) })),
      };
    case 'news':
      return { items: arr(site?.news).map((n, i) => ({ ref: i, date: n.date || '', title: r(n.title), text: r(n.text), image: n.image || '' })) };
    case 'photos':
      return {
        hero: { image: site?.hero?.image || '', image_alt: r(site?.hero?.image_alt) },
        about: site?.about ? { image: site.about.image || '', image_alt: r(site.about.image_alt) } : null,
        gallery: arr(site?.gallery?.images).map((g, i) => ({ ref: i, src: g.src || '', alt: r(g.alt) })),
      };
    case 'texts':
      return { hero_title: r(site?.hero?.title), hero_text: r(site?.hero?.text), about_text: arr(site?.about?.text).map(r), contact_text: r(site?.contact?.text) };
    case 'faq':
      return { items: arr(site?.faq).map((f, i) => ({ ref: i, q: r(f.q), a: r(f.a) })) };
    case 'reviews':
      return { items: arr(site?.reviews?.items).map((x, i) => ({ ref: i, author: x.author || '', text: r(x.text), rating: x.rating ?? '' })) };
    case 'shop':
      return {
        items: arr(site?.shop?.items).map((s, i) => ({
          ref: i, name: r(s.name), desc: r(s.desc), price: r(s.price), image: s.image || '', image_alt: r(s.image_alt), badge: r(s.badge), buy_url: s.buy_url || '',
        })),
      };
  }
}

// ---------- building: the form values back into the content, then the changes

export function buildChangeset(
  site: any, section: SectionId, values: Record<string, unknown>, plan: PlanId, lang: string, todayKey: string,
): { ok: true; changes: Change[] } | { ok: false; errors: { field: string; message: string }[] } {
  const errors: Errors = [];
  const err = (field: string, message: string) => errors.push({ field, message });
  if (!SECTIONS[section] || !sectionsFor(plan).includes(section)) {
    return { ok: false, errors: [{ field: 'section', message: 'Cette partie ne se modifie pas avec votre formule.' }] };
  }
  const langs: string[] = Array.isArray(site?.languages) && site.languages.length ? site.languages : [lang];
  const v = isPlain(values) ? values : {};

  const checkText = (field: string, value: string, max: number, required: boolean) => {
    if (/[<>]/.test(value)) err(field, 'Les signes < et > ne sont pas acceptés.');
    if (value.length > max) err(field, `${max} caractères maximum (actuellement ${value.length}).`);
    if (required && !value) err(field, 'Ce champ est obligatoire.');
  };
  /** a translated text: only `lang` is written; the other languages are filled at publication */
  const text = (field: string, old: unknown, raw: unknown, max: number, required = false) => {
    const value = str(raw);
    checkText(field, value, max, required);
    if (value === read(old, lang)) return old;
    if (!value) return undefined;
    if (isPlain(old)) return { ...old, [lang]: value };
    return langs.length > 1 ? { [lang]: value } : value;
  };
  /** a text that is not translated (prices, durations): stays a plain string unless it already has languages */
  const plainText = (field: string, old: unknown, raw: unknown, max: number, required = false) => {
    const value = str(raw);
    checkText(field, value, max, required);
    if (value === read(old, lang)) return old;
    if (!value) return undefined;
    return isPlain(old) ? { ...old, [lang]: value } : value;
  };
  /** a value written as is (phone, link, photo name, date) */
  const plain = (field: string, old: unknown, raw: unknown, re: RegExp | null, message: string, required = false) => {
    const value = str(raw);
    if (/[<>]/.test(value)) err(field, 'Les signes < et > ne sont pas acceptés.');
    else if (value && re && !re.test(value)) err(field, message);
    if (required && !value) err(field, 'Ce champ est obligatoire.');
    if (value === (typeof old === 'string' ? old : '')) return old;
    return value || undefined;
  };
  const photo = (field: string, old: unknown, raw: unknown, required = false) =>
    plain(field, old, raw, PHOTO_REF, 'Photo inconnue : choisissez-en une dans vos photos.', required);
  /** a list: each item keeps the fields the form does not show when it carries the `ref` of an existing item */
  const list = (field: string, oldList: unknown, raw: unknown, max: number, build: (old: any, item: any, f: string) => any) => {
    const olds = arr(oldList);
    const items = arr(raw);
    if (items.length > max) err(field, `${max} éléments maximum.`);
    return items.slice(0, max).map((item, i) => {
      const it = isPlain(item) ? item : {};
      const old = Number.isInteger(it.ref) && olds[it.ref as number] ? olds[it.ref as number] : undefined;
      return clean(build(old, it, `${field}.${i}`));
    });
  };

  const next: any = structuredClone(site ?? {});
  const L = LIMITS;

  switch (section) {
    case 'notice': {
      const old = site?.notice;
      const t = text('text', old?.text, v.text, L.short);
      if (t === undefined) { delete next.notice; break; }
      const from = plain('from', old?.from, v.from, DAY_KEY, 'Date invalide.') as string | undefined;
      const to = plain('to', old?.to, v.to, DAY_KEY, 'Date invalide.') as string | undefined;
      if (from && to && to < from) err('to', 'La fin est avant le début.');
      else if (to && to < todayKey) err('to', 'Cette date est déjà passée.');
      if (from && from !== old?.from && from < todayKey) err('from', 'Cette date est déjà passée.');
      const tone = TONES.includes(str(v.tone)) ? str(v.tone) : 'info';
      next.notice = clean({ ...(isPlain(old) ? old : {}), text: t, from, to, tone });
      break;
    }
    case 'hours': {
      const old = isPlain(site?.hours) ? site.hours : {};
      const h: any = { ...old };
      for (const d of DAYS) {
        const value = str(v[d]);
        if (value && !HOURS.test(value)) err(d, 'Format attendu : 09:00-12:00, 13:00-18:00 (vide = fermé).');
        h[d] = value === (old[d] ?? '') ? old[d] : value;
      }
      h.note = text('note', old.note, v.note, L.short);
      next.hours = clean(h);
      break;
    }
    case 'contact': {
      const b = isPlain(site?.brand) ? site.brand : {};
      const url = 'Adresse complète commençant par https://';
      next.brand = clean({
        ...b,
        phone: plain('phone', b.phone, v.phone, PHONE, 'Numéro de téléphone invalide.'),
        email: plain('email', b.email, v.email, EMAIL, 'Adresse e-mail invalide.'),
        address: plain('address', b.address, v.address, null, ''),
        maps_url: plain('maps_url', b.maps_url, v.maps_url, URL_HTTPS, url),
        instagram: plain('instagram', b.instagram, v.instagram, URL_HTTPS, url),
        facebook: plain('facebook', b.facebook, v.facebook, URL_HTTPS, url),
        booking_url: plain('booking_url', b.booking_url, v.booking_url, URL_HTTPS, url),
      });
      if (str(v.address).length > L.short) err('address', `${L.short} caractères maximum.`);
      if (!next.brand.phone && !next.brand.email) err('phone', 'Gardez au moins un téléphone ou un e-mail.');
      break;
    }
    case 'availability': {
      const old = isPlain(site?.availability) ? site.availability : {};
      const items = list('items', old.items, v.items, L.items.availability, (o, it, f) => {
        const places = it.places === '' || it.places == null ? undefined : Number(it.places);
        if (places !== undefined && !(Number.isInteger(places) && places >= 0)) err(`${f}.places`, 'Un nombre entier, 0 ou plus.');
        return {
          ...(o || {}),
          label: text(`${f}.label`, o?.label, it.label, L.title, true),
          date: plain(`${f}.date`, o?.date, it.date, DAY_KEY, 'Date invalide.'),
          places: places !== undefined && Number.isInteger(places) && places >= 0 ? places : undefined,
          full: it.full === true || it.full === 'on' ? true : undefined,
        };
      });
      const title = text('title', old.title, v.title, L.title);
      if (!items.length && title === undefined) delete next.availability;
      else next.availability = clean({ ...old, title, items });
      break;
    }
    case 'offer': {
      const groups = arr(site?.offer?.groups);
      const vg = arr(v.groups);
      if (vg.length !== groups.length) err('groups', 'Les groupes de prestations se changent avec le studio : envoyez-nous une demande.');
      const total = vg.reduce((n, g) => n + arr(g?.items).length, 0);
      if (total > L.items.offer) err('groups', `${L.items.offer} prestations maximum.`);
      if (groups.length) {
        next.offer.groups = groups.map((g, gi) => ({
          ...g,
          items: list(`groups.${gi}.items`, g.items, vg[gi]?.items, L.items.offer, (o, it, f) => ({
            ...(o || {}),
            name: text(`${f}.name`, o?.name, it.name, L.title, true),
            desc: text(`${f}.desc`, o?.desc, it.desc, L.short),
            price: plainText(`${f}.price`, o?.price, it.price, L.title),
            time: plainText(`${f}.time`, o?.time, it.time, L.title),
          })),
        }));
      }
      if (site?.prices || arr(v.prices).length) {
        const items = list('prices', site?.prices?.items, v.prices, L.items.offer, (o, it, f) => ({
          ...(o || {}),
          name: text(`${f}.name`, o?.name, it.name, L.title, true),
          price: plainText(`${f}.price`, o?.price, it.price, L.title, true),
          unit: text(`${f}.unit`, o?.unit, it.unit, L.title),
          text: text(`${f}.text`, o?.text, it.text, L.short),
        }));
        next.prices = { ...(isPlain(site?.prices) ? site.prices : {}), items };
      }
      break;
    }
    case 'news': {
      next.news = list('items', site?.news, v.items, L.items.news, (o, it, f) => {
        const date = plain(`${f}.date`, o?.date, it.date, DAY_KEY, 'Date invalide.', true);
        return {
          ...(o || {}),
          date,
          title: text(`${f}.title`, o?.title, it.title, L.title, true),
          text: text(`${f}.text`, o?.text, it.text, L.paragraph, true),
          image: photo(`${f}.image`, o?.image, it.image),
        };
      });
      if (!next.news.length && !site?.news) delete next.news;
      break;
    }
    case 'photos': {
      const hv = isPlain(v.hero) ? v.hero : {};
      if (site?.hero) {
        next.hero = clean({ ...site.hero, image: photo('hero.image', site.hero.image, hv.image), image_alt: text('hero.image_alt', site.hero.image_alt, hv.image_alt, L.short) });
      }
      const av = isPlain(v.about) ? v.about : {};
      if (site?.about) {
        next.about = clean({ ...site.about, image: photo('about.image', site.about.image, av.image), image_alt: text('about.image_alt', site.about.image_alt, av.image_alt, L.short) });
      }
      if (site?.gallery || arr(v.gallery).length) {
        const images = list('gallery', site?.gallery?.images, v.gallery, L.items.gallery, (o, it, f) => ({
          ...(o || {}),
          src: photo(`${f}.src`, o?.src, it.src, true),
          alt: text(`${f}.alt`, o?.alt, it.alt, L.short),
        }));
        next.gallery = { ...(isPlain(site?.gallery) ? site.gallery : {}), images };
      }
      break;
    }
    case 'texts': {
      if (site?.hero) {
        next.hero = clean({ ...site.hero, title: text('hero_title', site.hero.title, v.hero_title, L.title, true), text: text('hero_text', site.hero.text, v.hero_text, L.short) });
      }
      if (site?.about) {
        const paragraphs = arr(v.about_text).map(str).filter(Boolean);
        if (paragraphs.length > 8) err('about_text', '8 paragraphes maximum.');
        const olds = arr(site.about.text);
        next.about.text = paragraphs.slice(0, 8).map((p, i) => text(`about_text.${i}`, olds[i], p, L.paragraph, true));
      }
      if (site?.contact || str(v.contact_text)) {
        next.contact = clean({ ...(isPlain(site?.contact) ? site.contact : {}), text: text('contact_text', site?.contact?.text, v.contact_text, L.short) });
      }
      break;
    }
    case 'faq': {
      next.faq = list('items', site?.faq, v.items, L.items.faq, (o, it, f) => ({
        ...(o || {}),
        q: text(`${f}.q`, o?.q, it.q, L.short, true),
        a: text(`${f}.a`, o?.a, it.a, L.paragraph, true),
      }));
      if (!next.faq.length && !site?.faq) delete next.faq;
      break;
    }
    case 'reviews': {
      const items = list('items', site?.reviews?.items, v.items, L.items.reviews, (o, it, f) => {
        const rating = it.rating === '' || it.rating == null ? undefined : Number(it.rating);
        if (rating !== undefined && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) err(`${f}.rating`, 'Une note de 1 à 5.');
        return {
          ...(o || {}),
          author: plainText(`${f}.author`, o?.author, it.author, L.title, true),
          text: text(`${f}.text`, o?.text, it.text, L.paragraph, true),
          rating: rating !== undefined && Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : undefined,
        };
      });
      if (site?.reviews || items.length) next.reviews = { ...(isPlain(site?.reviews) ? site.reviews : {}), items };
      break;
    }
    case 'shop': {
      const items = list('items', site?.shop?.items, v.items, L.items.shop, (o, it, f) => ({
        ...(o || {}),
        name: text(`${f}.name`, o?.name, it.name, L.title, true),
        desc: text(`${f}.desc`, o?.desc, it.desc, L.short),
        price: plainText(`${f}.price`, o?.price, it.price, L.title, true),
        image: photo(`${f}.image`, o?.image, it.image),
        image_alt: text(`${f}.image_alt`, o?.image_alt, it.image_alt, L.short),
        badge: text(`${f}.badge`, o?.badge, it.badge, L.title),
        buy_url: plain(`${f}.buy_url`, o?.buy_url, it.buy_url, STRIPE, 'Un lien de paiement Stripe (https://buy.stripe.com/…).', true),
      }));
      if (site?.shop || items.length) next.shop = { ...(isPlain(site?.shop) ? site.shop : {}), items };
      break;
    }
  }

  if (errors.length) return { ok: false, errors };
  const changes: Change[] = [];
  diff(site ?? {}, next, '', changes);
  return { ok: true, changes };
}

// ---------- applying, sorting, translating

/** The content with the changes applied (the input is not changed). `after: undefined` removes the key. */
export function applyChanges(site: any, changes: Change[]): any {
  const out = structuredClone(site ?? {});
  for (const c of changes) {
    const keys = c.path.split('.');
    let cur = out;
    for (const [i, k] of keys.slice(0, -1).entries()) {
      if (!cur[k] || typeof cur[k] !== 'object') cur[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
      cur = cur[k];
    }
    const last = keys[keys.length - 1];
    if (c.after === undefined) delete cur[last];
    else cur[last] = structuredClone(c.after);
  }
  return out;
}

const FAST = new Set(Object.entries(SECTIONS).filter(([, s]) => s.fast).map(([k]) => k));

/** Notice, hours and availability go online at once; everything else waits for the studio. */
export function splitFast(changes: Change[]): { fast: Change[]; slow: Change[] } {
  const fast: Change[] = [];
  const slow: Change[] = [];
  for (const c of changes) (FAST.has(c.path.split('.')[0]) ? fast : slow).push(c);
  return { fast, slow };
}

const NEVER_KEYS = new Set(['price', 'time', 'phone', 'email', 'date', 'places', 'buy_url', 'src', 'image', 'maps_url', 'booking_url', 'instagram', 'facebook', 'rating', 'author', 'address']);
const lastKey = (keys: string[]) => [...keys].reverse().find((k) => !/^\d+$/.test(k)) || '';

/**
 * The texts to translate after these changes (paths to give translateInto): a text edited in `lang`, or a
 * text in `lang` that a new or reordered item brings and that was not there before. Never hours, prices,
 * phones, links or dates.
 */
export function translatablePaths(changes: Change[], lang: string): string[] {
  const out: string[] = [];
  const add = (keys: string[]) => {
    if (keys[0] === 'hours' || NEVER_KEYS.has(lastKey(keys))) return;
    const p = keys.join('.');
    if (!out.includes(p)) out.push(p);
  };
  for (const c of changes) {
    const keys = c.path.split('.');
    if (keys[0] === 'hours') continue;
    if (keys[keys.length - 1] === lang && typeof c.after === 'string') { add(keys.slice(0, -1)); continue; }
    const known = new Set<string>();
    const collect = (v: unknown) => {
      if (isPlain(v)) { if (typeof v[lang] === 'string') known.add(v[lang]); Object.values(v).forEach(collect); }
      else if (Array.isArray(v)) v.forEach(collect);
    };
    collect(c.before);
    const walk = (v: unknown, at: string[]) => {
      if (isPlain(v) && typeof v[lang] === 'string') { if (!known.has(v[lang])) add(at); return; }
      if (isPlain(v)) for (const [k, x] of Object.entries(v)) walk(x, [...at, k]);
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...at, String(i)]));
    };
    walk(c.after, keys);
  }
  return out;
}
