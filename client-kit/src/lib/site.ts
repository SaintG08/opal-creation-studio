// Reads clients/<slug>/site.json (the client's content) and gives the pages what they need:
// translated text, page links in every language, images with their real size, contrast-safe colours.
import raw from '@client/site.json';
import { LANGS, SLUG, LABEL, PAGE_IDS, type Lang, type PageId, type FixedPage } from './i18n';
import { noticeActive, visibleAvailability, todayKey } from '@shared/dated';
export { noticeActive, visibleAvailability };

/** A text in several languages ("Bonjour" for all, or { "fr": "Bonjour", "nl": "Hallo" }). */
export type L = string | Partial<Record<Lang, string>>;
export interface Link { label: L; href: string }
/** price: "14,50 €", or translated when it has words ({ "fr": "dès 65 €", "nl": "vanaf 65 €" }).
 *  An item with a `slug` is a service sheet ("fiche"): it gets its own page under services/<slug>. */
export interface Item {
  name: L; desc?: L; price?: L; time?: L; tag?: L;
  slug?: L; text?: L[]; points?: L[]; image?: string; image_alt?: L;
}

export type Theme = 'lumen' | 'nacre' | 'chene' | 'canopee';
export interface Site {
  project_id?: string;
  plan: 'quartz' | 'opale' | 'diamant';
  theme: Theme;
  status: 'draft' | 'preview' | 'live';
  /** a studio demo: fictional business, a discreet band says so, the form sends nothing */
  demo?: boolean;
  site_url?: string;
  form_endpoint?: string;
  languages: Lang[];
  pages: PageId[];
  /** accent: buttons and links (all plans); accent2: the second colour (light of the Diamant mist, decorations) */
  colors?: { accent?: string; accent2?: string };
  /** Opale and Diamant only: a design made for this client (ignored for Quartz). */
  design?: {
    hero?: 'split' | 'bleed' | 'center';
    shape?: 'square' | 'soft' | 'round';
    /** amount of motion: calme (default) or vive */
    mood?: 'calme' | 'vive';
    font?: 'fraunces' | 'cormorant' | 'archivo' | 'geist';
    /** Diamant only: the 3D layer of the first screen ('none' = no 3D; the mist intro stays) */
    scene?: 'shards' | 'orbs' | 'waves' | 'none';
    palette?: Partial<Record<'bg' | 'bg2' | 'ink' | 'ink2' | 'muted' | 'line' | 'dark' | 'accent2', string>>;
  };
  brand: {
    name: string; tagline?: L; phone?: string; email?: string; address?: string; maps_url?: string;
    /** Opale+: map and booking calendar shown on the contact page, loaded only when the visitor clicks */
    maps_embed?: string; booking_embed?: string;
    instagram?: string; facebook?: string; company_number?: string; booking_url?: string; logo?: string;
  };
  seo: { title: L; description: L };
  hero: { kicker?: L; title: L; text?: L; image?: string; image_alt?: L; cta?: Link; cta2?: Link };
  promises?: { title: L; text: L }[];
  about?: { title: L; text: L[]; image?: string; image_alt?: L; facts?: { value: L; label: L }[] };
  offer?: { kind?: 'services' | 'menu'; title?: L; intro?: L; groups: { name: L; items: Item[] }[] };
  gallery?: { title?: L; images: { src: string; alt: L }[] };
  reviews?: { google_url?: string; items: { author: string; text: L; rating?: number; source?: string }[] };
  faq?: { q: L; a: L }[];
  prices?: { intro?: L; items: { name: L; price: L; unit?: L; text?: L; features?: L[] }[]; note?: L };
  team?: { name: string; role: L; text?: L; image?: string }[];
  news?: { date: string; title: L; text: L; image?: string }[];
  hours?: Partial<Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', string>> & { note?: L };
  areas?: string[];
  contact?: { title?: L; text?: L; form?: boolean };
  /** Diamant: products sold with Stripe payment links (created free in the client's own Stripe account) */
  shop?: { intro?: L; note?: L; items: { name: L; desc?: L; price: L; image?: string; image_alt?: L; buy_url: string; badge?: L }[] };
  /** Diamant: words scrolling in a band under the first screen */
  ticker?: L[];
  /** Opale and Diamant: pages made for the client, beyond the standard ones */
  extra_pages?: ExtraPage[];
  /** a band on top of every page (holidays, works, a promotion), shown from `from` to `to` included (YYYY-MM-DD) */
  notice?: { text: L; from?: string; to?: string; tone?: 'info' | 'fermeture' | 'promotion' };
  /** dates and places (workshops, slots, rentals): items dated before today are hidden; places 0 = full */
  availability?: { title?: L; items: { label: L; date?: string; places?: number; full?: boolean }[] };
}
export interface ExtraPage {
  key: string; label: L; slug: L; title: L; intro?: L; image?: string; image_alt?: L;
  sections: { title?: L; text: L[]; image?: string; image_alt?: L }[];
}

export const site = raw as unknown as Site;
export const DEFAULT: Lang = site.languages[0] || 'fr';
export const langs = site.languages.filter((l) => (LANGS as readonly string[]).includes(l));

// ---------- text ----------
/** Typography: a no-break space keeps "14 €", "30 min" or "Prix :" together (French punctuation rules). */
function typo(s: string, lang: Lang) {
  let out = s.replace(/(\d) (€|%)/g, '$1 $2');
  if (lang === 'fr') {
    out = out.replace(/« /g, '« ').replace(/ ([:;!?»])/g, ' $1').replace(/(\d) (h\b|min\b|km\b|cm\b|m²)/g, '$1 $2');
  }
  return out;
}

/** The text in the page's language (falls back to the main language: the check script reports gaps). */
export function t(v: L | undefined, lang: Lang): string {
  if (v == null) return '';
  if (typeof v === 'string') return typo(v, lang);
  const s = v[lang] ?? v[DEFAULT] ?? Object.entries(v).find(([k, x]) => k !== '_todo_translate' && typeof x === 'string')?.[1] ?? '';
  return typo(String(s), lang);
}

/** Replaces {name}, {email}, {n} in an interface sentence. */
export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

// ---------- addresses ----------
/** The folder the site is served from: "/" on the client's domain, "/realisations/<slug>/" for a studio demo. */
export const BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
/** A file of the site (photo, favicon) with the right folder in front. */
export const asset = (path: string) => `${BASE}${path.replace(/^\//, '')}`;

const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Pages made for the client (Opale and Diamant only). */
export const extras = (): ExtraPage[] => (site.plan !== 'quartz' ? site.extra_pages ?? [] : []);
export const extra = (p: PageId) => (p.startsWith('x:') ? extras().find((e) => e.key === p.slice(2)) : undefined);

/** Service sheets: items of the services / menu list that have their own page (published with the Services page). */
export interface Fiche { key: string; item: Item; group: L }
const allFiches: Fiche[] = (site.offer?.groups ?? []).flatMap((g) => g.items.filter((it) => it.slug).map((it) => ({ key: slugify(t(it.slug, DEFAULT)), item: it, group: g.name })))
  .filter((f, i, a) => f.key && a.findIndex((x) => x.key === f.key) === i);
export const fiches = (): Fiche[] => (site.pages.includes('services') ? allFiches : []);
export const fiche = (p: PageId) => (p.startsWith('s:') ? fiches().find((f) => f.key === p.slice(2)) : undefined);
export const ficheOf = (it: Item) => fiches().find((f) => f.item === it);

export const has = (p: PageId) => (p.startsWith('x:') ? !!extra(p) : p.startsWith('s:') ? !!fiche(p) : p === 'boutique' ? site.plan === 'diamant' && site.pages.includes(p) : site.pages.includes(p));
const offerKey = () => (site.offer?.kind === 'menu' ? 'menu' : 'services');
const key = (p: FixedPage) => (p === 'services' ? offerKey() : p);
export const pageLabel = (p: PageId, lang: Lang) => {
  const x = extra(p);
  if (x) return t(x.label, lang);
  const f = fiche(p);
  if (f) return t(f.item.name, lang);
  return LABEL[key(p as FixedPage)][lang];
};

/** Link to a page in a language: home of the main language at the base, others under "nl/", "en/"…
 *  A service sheet lives under the services page: services/<slug>/ (diensten/<slug>/ in Dutch…). */
export function href(p: PageId, lang: Lang) {
  const root = lang === DEFAULT ? BASE : `${BASE}${lang}/`;
  const f = fiche(p);
  if (f) return `${root}${SLUG[offerKey()][lang]}/${slugify(t(f.item.slug, lang)) || f.key}/`;
  const x = extra(p);
  const slug = x ? slugify(t(x.slug, lang)) || x.key : SLUG[key(p as FixedPage)][lang];
  return slug ? `${root}${slug}/` : root;
}

/** The menu: standard pages in order, the client's own pages just before the FAQ and contact. */
export function navPages(): PageId[] {
  const std = PAGE_IDS.filter((p) => p !== 'accueil' && has(p));
  const tail = std.filter((p) => p === 'faq' || p === 'contact');
  return [...std.filter((p) => !tail.includes(p)), ...extras().map((e) => `x:${e.key}` as PageId), ...tail];
}

/** Every page to build: [page, lang, path without slashes]. */
export function allPages() {
  const ids: PageId[] = [...PAGE_IDS.filter((p) => has(p)), ...extras().map((e) => `x:${e.key}` as PageId), ...fiches().map((f) => `s:${f.key}` as PageId), 'merci', 'confidentialite'];
  if (!ids.includes('accueil')) ids.unshift('accueil');
  return langs.flatMap((lang) => ids.map((p) => ({ page: p, lang, path: href(p, lang).slice(BASE.length).replace(/\/$/g, '') || undefined })));
}

/** "tel", "booking", "page:contact" or a normal link. */
export function resolve(h: string | undefined, lang: Lang) {
  if (!h) return href(has('contact') ? 'contact' : 'accueil', lang);
  if (h === 'tel') return site.brand.phone ? `tel:${site.brand.phone.replace(/[^+\d]/g, '')}` : href('contact', lang);
  if (h === 'booking') return site.brand.booking_url || href('contact', lang);
  if (h.startsWith('page:')) {
    const p = h.slice(5) as PageId;
    return has(p) ? href(p, lang) : `${href('accueil', lang)}#${p}`;
  }
  return h;
}

// ---------- images ----------
// The generator writes public/img/<name>.webp (≤ 1600 px), -md (≤ 1024 px), -sm (≤ 640 px) and their sizes in images.json.
const manifests = import.meta.glob('@client/images.json', { eager: true, import: 'default' });
const manifest = (Object.values(manifests)[0] || {}) as Record<string, { w: number; h: number; mw?: number; sw: number }>;

/** A photo of the site, or null when it is not there yet (a draft never shows a broken image). */
export function img(name: string | undefined) {
  if (!name) return null;
  const m = manifest[name];
  if (!m) return null;
  const set = [[asset(`img/${name}-sm.webp`), m.sw], [asset(`img/${name}-md.webp`), m.mw], [asset(`img/${name}.webp`), m.w]]
    .filter(([, w], i, a) => w && (i === a.length - 1 || (w as number) < m.w))
    .map(([u, w]) => `${u} ${w}w`);
  return {
    // the 1024 px version is the fallback: enough for most screens, a third of the weight of 1600 px
    src: m.mw ? asset(`img/${name}-md.webp`) : asset(`img/${name}.webp`),
    full: asset(`img/${name}.webp`),
    srcset: set.length > 1 ? set.join(', ') : undefined,
    width: m.w,
    height: m.h,
  };
}

// ---------- colours ----------
function lum(hex: string) {
  const c = hex.replace('#', '');
  const n = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const isHex = (v?: string) => !!v && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);

/** Opale and Diamant: gentle animations, full-screen gallery, map and booking loaded on click. */
export const motion = site.plan !== 'quartz';
const design = motion ? site.design || {} : {};
/** "vive": more movement while scrolling (Opale and Diamant). */
export const vive = motion && design.mood === 'vive';
const DEFAULT_HERO = { lumen: 'split', nacre: 'bleed', chene: 'split', canopee: 'split' } as const;
/** Diamant: 3D first screen, mist intro, spectacular effects (CSS), shop. Everything switches off in light mode. */
export const diamant = site.plan === 'diamant';
const DEFAULT_SCENE = { lumen: 'orbs', nacre: 'orbs', chene: 'shards', canopee: 'orbs' } as const;
export const sceneKind = diamant && design.scene !== 'none'
  ? (design.scene && ['shards', 'orbs', 'waves'].includes(design.scene) ? design.scene : DEFAULT_SCENE[site.theme])
  : null;
export const heroVariant = design.hero && ['split', 'bleed', 'center'].includes(design.hero) ? design.hero : DEFAULT_HERO[site.theme];

const THEME_ACCENT2 = { lumen: '#e3a86b', nacre: '#c9a27a', chene: '#d79a5b', canopee: '#79c2d4' } as const;
/** The client's two colours, as the Diamant mist uses them (light shafts, halos, pollen). */
export const mistColors = () => [site.colors?.accent, site.colors?.accent2 || site.design?.palette?.accent2 || THEME_ACCENT2[site.theme]].filter(isHex) as string[];

const SHAPES: Record<string, string> = {
  square: '--radius:0;--radius-sm:0;--radius-img:0;--radius-field:0;--btn-radius:0;--hero-radius:0;--hero-radius-sm:0',
  soft: '--radius:12px;--radius-sm:8px;--radius-img:12px;--radius-field:8px;--btn-radius:10px;--hero-radius:16px;--hero-radius-sm:12px',
  round: '--radius:22px;--radius-sm:16px;--radius-img:24px;--radius-field:12px;--btn-radius:999px;--hero-radius:28px;--hero-radius-sm:22px',
};
const PALETTE: Record<string, string> = { bg: '--bg', bg2: '--bg-2', ink: '--ink', ink2: '--ink-2', muted: '--muted', line: '--line', dark: '--dark', accent2: '--accent-2' };

/** Inline CSS variables: the client's accent colour (all plans) and, for Opale / Diamant, their own palette and shapes.
 *  Button text and coloured text stay readable whatever the colour (contrast ≥ 4.5:1). */
export function colorVars() {
  const out: string[] = [];
  for (const [k, v] of Object.entries(design.palette || {})) if (PALETTE[k] && isHex(v)) out.push(`${PALETTE[k]}:${v}`);
  if (design.shape && SHAPES[design.shape]) out.push(SHAPES[design.shape]);
  const a = site.colors?.accent;
  if (isHex(a)) {
    const bg = isHex(design.palette?.bg) ? design.palette!.bg! : '#ffffff';
    const ink = isHex(design.palette?.ink) ? design.palette!.ink! : '#1d1b18';
    out.push(`--accent:${a}`, `--accent-hover:color-mix(in srgb, ${a} 82%, black)`, `--accent-ink:${contrast(a!, '#ffffff') >= 4.5 ? '#ffffff' : '#1d1b18'}`,
      `--accent-text:${contrast(a!, bg) >= 4.5 ? a : ink}`);
  }
  // the second colour only decorates (halos, lines, glows): it never carries text, so any colour works
  const a2 = site.colors?.accent2;
  if (isHex(a2)) out.push(`--accent-deco:${a2}`);
  return out.length ? out.join(';') : undefined;
}

export const year = new Date().getFullYear();

// the site is rebuilt on the days a notice starts or ends and an availability passes (studio: datedRebuildsDue)
export const today = todayKey();
export const notice = noticeActive(site.notice, today) ? site.notice : undefined;
export const availability = visibleAvailability(site.availability?.items, today);
