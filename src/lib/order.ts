// What the configurator (/commander) sends, checked and cleaned. Pure: no database, no Astro.
// api/projet/create.ts calls validateOrder() then orderColumns(); the page script can reuse the
// same rules step by step (each error carries the step it belongs to).
// Tested in tests/order.test.ts. The .ts extension lets `node --test` load this file without Astro.
import { PLANS, isPlan, THEMES, PAGE_OPTIONS, FEATURE_OPTIONS, LANG_OPTIONS, DEADLINES, sitePrice, SUBSCRIPTIONS, isBilling, type Billing, type PlanId } from './pricing.ts';

const NBSP = '\u00a0';

// ---------- structure (step 3) ----------

export const HERO_OPTIONS = ['split', 'bleed', 'center'] as const;
export const SHAPE_OPTIONS = ['square', 'soft', 'round'] as const;
export const MOOD_OPTIONS = ['calme', 'vive'] as const;
export type Hero = (typeof HERO_OPTIONS)[number];
export type Shape = (typeof SHAPE_OPTIONS)[number];
export type Mood = (typeof MOOD_OPTIONS)[number];
export interface Layout { hero: Hero; shape: Shape; mood: Mood }

/** The hero each theme was designed with (same defaults as the client-site kit). */
const THEME_HERO: Record<string, Hero> = { lumen: 'split', nacre: 'bleed', chene: 'split', canopee: 'bleed' };
export const LAYOUT_DEFAULT: Layout = Object.freeze({ hero: 'split', shape: 'soft', mood: 'calme' }) as Layout;

/** The default structure of a theme. Quartz always keeps it. */
export const defaultLayout = (theme?: string | null): Layout =>
  ({ ...LAYOUT_DEFAULT, hero: THEME_HERO[String(theme)] ?? LAYOUT_DEFAULT.hero });

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  (list as readonly string[]).includes(String(v)) ? (v as T) : fallback;

/** Reads projects.layout (JSON). Missing or broken values fall back to the theme's defaults. */
export function parseLayout(json: string | null | undefined, theme?: string | null): Layout {
  const d = defaultLayout(theme);
  let o: any = {};
  try { o = JSON.parse(json || '{}') || {}; } catch { o = {}; }
  return { hero: oneOf(o.hero, HERO_OPTIONS, d.hero), shape: oneOf(o.shape, SHAPE_OPTIONS, d.shape), mood: oneOf(o.mood, MOOD_OPTIONS, d.mood) };
}

// ---------- themes, pages ----------

/** Theme ids accepted at order time: the cards of pricing.ts plus canopée, the Deluxe eco-futurist theme. */
export const THEME_IDS: string[] = [...new Set([...THEMES.map((t) => t.id), 'canopee'])];

/** Always part of the site, and counted in the tier's page limit. */
export const ALWAYS_PAGES = ['Accueil', 'Contact'];
const SHOP = /boutique/i;

// ---------- colours (step 5) ----------

/** "#abc" or "#AABBCC" become "#aabbcc"; empty gives null; anything else gives undefined (invalid). */
export function normalizeHex(v: unknown): string | null | undefined {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  return /^#[0-9a-f]{6}$/.test(s) ? s : undefined;
}

/** projects.colors holds the main colour then the client's note: "#3f7d5c · tons de mon logo". */
export function joinColors(accent: string | null, note: string): string {
  return [accent, note.trim()].filter(Boolean).join(' · ');
}

/** Reads projects.colors back: the main colour (if one was chosen) and the free note. */
export function splitColors(colors: string | null | undefined): { accent: string | null; note: string } {
  const s = String(colors ?? '').trim();
  const m = /^(#[0-9a-f]{6})\b(?:\s*·\s*)?([\s\S]*)$/i.exec(s);
  return m ? { accent: m[1].toLowerCase(), note: m[2].trim() } : { accent: null, note: s };
}

// ---------- logo (step 5) ----------

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
/** For the file input's accept attribute. */
export const LOGO_ACCEPT = '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml';
const EXT_TYPE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };

export interface LogoInfo { name: string; type: string; ext: string; size: number }
type LogoCheck = { ok: true; type: string; ext: string } | { ok: false; error: string };

const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase();

/** Type and size of a logo, from what the browser declares (the bytes are checked by inspectLogo). */
export function checkLogo(f: { type?: string | null; size?: number | null; name?: string | null }): LogoCheck {
  const name = String(f.name || '');
  const ext = extOf(name);
  let type = String(f.type || '').toLowerCase().split(';')[0].trim();
  if (!type || type === 'application/octet-stream') type = EXT_TYPE[ext] || type;
  if (!LOGO_TYPES[type]) return { ok: false, error: `Logo${NBSP}: formats acceptés PNG, JPEG, WebP ou SVG.` };
  if (ext && EXT_TYPE[ext] && EXT_TYPE[ext] !== type) return { ok: false, error: `Logo${NBSP}: l'extension du fichier ne correspond pas à son format.` };
  const size = Number(f.size) || 0;
  if (size <= 0) return { ok: false, error: `Logo${NBSP}: le fichier est vide.` };
  if (size > LOGO_MAX_BYTES) return { ok: false, error: `Logo${NBSP}: 2${NBSP}Mo maximum.` };
  return { ok: true, type, ext: LOGO_TYPES[type] };
}

/** The real format of a file, read from its first bytes: PNG, JPEG, WebP or SVG, else null. */
export function sniffLogo(bytes: Uint8Array): string | null {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  const head = new TextDecoder('utf-8', { fatal: false }).decode(b.subarray(0, 2048)).replace(/^﻿/, '').trimStart();
  if (head.startsWith('<') && /<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return null;
}

/** A logo SVG must stay a drawing: no script, event handler, external document or entity. */
export function svgIsSafe(text: string): boolean {
  return !/<script|<foreignobject|<iframe|<embed|<object|<!entity|javascript:|\son[a-z]+\s*=/i.test(text);
}

/** Full check of an uploaded logo: declared type and size, real format from the bytes, and SVG content. */
export async function inspectLogo(file: { type?: string | null; size?: number | null; name?: string | null; arrayBuffer(): Promise<ArrayBuffer> }): Promise<LogoCheck> {
  const c = checkLogo(file);
  if (!c.ok) return c;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > LOGO_MAX_BYTES) return { ok: false, error: `Logo${NBSP}: 2${NBSP}Mo maximum.` };
  if (sniffLogo(bytes) !== c.type) return { ok: false, error: `Logo${NBSP}: le fichier est illisible ou ne correspond pas à son format.` };
  if (c.type === 'image/svg+xml' && !svgIsSafe(new TextDecoder().decode(bytes))) {
    return { ok: false, error: `Logo${NBSP}: ce SVG contient du code. Envoyez-le en PNG ou en SVG simple.` };
  }
  return c;
}

// ---------- the whole order ----------

/** The 7 steps of the configurator, in order (errors point to them with `step`, 1-based). */
export const ORDER_STEPS = ['Niveau', 'Thème', 'Forme et structure', 'Pages', 'Couleurs et logo', 'Besoins', 'Vous'] as const;
/** Which step each form field belongs to. */
export const FIELD_STEP: Record<string, number> = {
  plan: 1, billing: 1, theme: 2, hero: 3, shape: 3, mood: 3, pages: 4, features: 4, languages: 4, lang: 4,
  accent: 5, accent2: 5, colors: 5, logo: 5,
  sector: 6, objective: 6, deadline: 6, current_site: 6, domain: 6, inspiration: 6,
  name: 7, company: 7, email: 7, phone: 7, consent: 7,
};

export interface OrderError { field: string; step: number; message: string }

export interface OrderData {
  plan: PlanId;
  theme: string;
  /** Quartz always gets the theme's defaults */
  layout: Layout;
  /** in the order of PAGE_OPTIONS, Accueil and Contact always included */
  pages: string[];
  features: string[];
  languages: string[];
  /** language of our exchanges with the client */
  lang: string;
  /** main colour, #rrggbb, null when the theme's colour is kept */
  accent: string | null;
  /** accent colour, #rrggbb or null */
  accent2: string | null;
  colorNote: string;
  /** declared logo (type and size checked); run inspectLogo on the file before storing it */
  logo: LogoInfo | null;
  sector: string;
  objective: string;
  deadline: string;
  currentSite: string;
  domain: string;
  inspiration: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  /** Tranquillité ticked: noted now, it starts at launch */
  /** how the plan's subscription is paid once the site is online */
  billing: Billing;
}

export type OrderResult = { ok: true; data: OrderData } | { ok: false; errors: OrderError[] };

/** FormData, URLSearchParams, or a plain object ({ pages: ['À propos'], plan: 'opale', ... }). */
export type OrderInput = { get(name: string): unknown; getAll(name: string): unknown[] } | Record<string, unknown>;

function reader(input: OrderInput) {
  if (typeof (input as any)?.getAll === 'function') {
    const f = input as { get(name: string): unknown; getAll(name: string): unknown[] };
    return { one: (k: string) => f.get(k), many: (k: string) => f.getAll(k) };
  }
  const o = (input || {}) as Record<string, unknown>;
  return {
    one: (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[])[0] : o[k]),
    many: (k: string) => (o[k] == null ? [] : Array.isArray(o[k]) ? (o[k] as unknown[]) : [o[k]]),
  };
}

const isFileLike = (v: unknown): v is { name: string; type: string; size: number } =>
  !!v && typeof v === 'object' && 'size' in (v as any) && 'type' in (v as any) && 'name' in (v as any);

/** Trimmed text, cut to `max` characters. Files and objects give ''. */
function text(v: unknown, max: number) {
  if (v == null || typeof v === 'object') return '';
  return String(v).replace(/\r\n?/g, '\n').trim().slice(0, max);
}
const line = (v: unknown, max: number) => text(v, max).replace(/\s+/g, ' ');
const flag = (v: unknown) => v === true || v === 1 || (typeof v === 'string' && v !== '' && v !== '0' && v.toLowerCase() !== 'false');
const pick = (vals: unknown[], allowed: readonly string[]) => {
  const chosen = new Set(vals.filter((v) => typeof v === 'string').map((v) => (v as string).trim()));
  return allowed.filter((a) => chosen.has(a));
};
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

function cleanDomain(v: unknown) {
  const t = line(v, 120);
  if (!t || /\s/.test(t)) return t;
  return t.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
}

/** Checks and cleans the configurator's answers. The price is never read from the form. */
export function validateOrder(input: OrderInput): OrderResult {
  const r = reader(input);
  const errors: OrderError[] = [];
  const fail = (field: string, message: string) => errors.push({ field, step: FIELD_STEP[field] ?? 7, message });

  // 1. tier
  const planRaw = line(r.one('plan'), 20).toLowerCase();
  if (!isPlan(planRaw)) fail('plan', 'Choisissez un niveau.');
  const plan: PlanId = isPlan(planRaw) ? planRaw : 'opale';
  const tier = PLANS[plan];
  // the plan's subscription (mandatory from launch): monthly unless the client picks yearly
  const billingRaw = line(r.one('billing'), 10).toLowerCase();
  if (billingRaw && !isBilling(billingRaw)) fail('billing', 'Choisissez un paiement par mois ou par an.');
  const billing: Billing = isBilling(billingRaw) ? billingRaw : 'mois';

  // 2. theme
  const theme = line(r.one('theme'), 20).toLowerCase();
  if (!THEME_IDS.includes(theme)) fail('theme', 'Choisissez un thème.');

  // 3. structure: Quartz keeps the theme's defaults
  const d = defaultLayout(theme);
  const layout: Layout = plan === 'quartz' ? d : {
    hero: oneOf(line(r.one('hero'), 10), HERO_OPTIONS, d.hero),
    shape: oneOf(line(r.one('shape'), 10), SHAPE_OPTIONS, d.shape),
    mood: oneOf(line(r.one('mood'), 10), MOOD_OPTIONS, d.mood),
  };

  // 4. pages and languages
  const chosen = new Set([...pick(r.many('pages'), PAGE_OPTIONS), ...ALWAYS_PAGES]);
  const order = [...PAGE_OPTIONS, ...ALWAYS_PAGES.filter((p) => !PAGE_OPTIONS.includes(p))];
  const pages = order.filter((p) => chosen.has(p));
  const features = pick(r.many('features'), FEATURE_OPTIONS);
  if (plan !== 'diamant' && (pages.some((p) => SHOP.test(p)) || features.some((f) => SHOP.test(f)))) {
    fail(pages.some((p) => SHOP.test(p)) ? 'pages' : 'features', 'La boutique en ligne est réservée au niveau Diamant.');
  }
  if (pages.length > tier.maxPages) {
    fail('pages', `Le niveau ${tier.name} comprend ${tier.maxPages} pages au maximum, Accueil et Contact compris.`);
  }
  const languages = pick(r.many('languages'), LANG_OPTIONS);
  if (!languages.length) fail('languages', 'Choisissez au moins une langue.');
  const langRaw = line(r.one('lang'), 40);
  const lang = LANG_OPTIONS.includes(langRaw) ? langRaw : 'Français';

  // 5. colours and logo
  const accent = normalizeHex(r.one('accent'));
  if (accent === undefined) fail('accent', `Couleur principale${NBSP}: utilisez le format #rrggbb.`);
  const accent2 = normalizeHex(r.one('accent2'));
  if (accent2 === undefined) fail('accent2', `Couleur d'accent${NBSP}: utilisez le format #rrggbb.`);
  const colorNote = line(r.one('colors'), 200);
  let logo: LogoInfo | null = null;
  const file = r.one('logo');
  if (isFileLike(file) && (file.size > 0 || file.name)) {
    const c = checkLogo(file);
    if (c.ok) logo = { name: String(file.name).slice(-160), type: c.type, ext: c.ext, size: file.size };
    else if ('error' in c) fail('logo', c.error);
  }

  // 6. needs
  const sector = line(r.one('sector'), 160);
  if (!sector) fail('sector', 'Indiquez votre métier et votre commune.');
  const objective = text(r.one('objective'), 1500);
  if (!objective) fail('objective', 'Décrivez en quelques mots ce que le site doit vous apporter.');
  const deadlineRaw = line(r.one('deadline'), 80);
  const deadline = DEADLINES.includes(deadlineRaw) ? deadlineRaw : '';

  // 7. you
  const name = line(r.one('name'), 120);
  if (!name) fail('name', 'Indiquez votre nom.');
  const email = line(r.one('email'), 200).toLowerCase();
  if (!isEmail(email)) fail('email', 'Adresse e-mail invalide.');
  if (!flag(r.one('consent'))) fail('consent', 'Merci d\'accepter la politique de confidentialité.');

  if (errors.length) return { ok: false, errors: errors.sort((a, b) => a.step - b.step) };
  return {
    ok: true,
    data: {
      plan, theme, layout, pages, features, languages, lang,
      accent: accent ?? null, accent2: accent2 ?? null, colorNote, logo,
      sector, objective, deadline,
      currentSite: line(r.one('current_site'), 200),
      domain: cleanDomain(r.one('domain')),
      inspiration: text(r.one('inspiration'), 400),
      name, company: line(r.one('company'), 160), email, phone: line(r.one('phone'), 40),
      billing,
    },
  };
}

/** The values of the new `projects` row (status, ids and dates are set by the caller). Prices come from pricing.ts. */
export function orderColumns(d: OrderData) {
  return {
    plan: d.plan,
    theme: d.theme,
    colors: joinColors(d.accent, d.colorNote),
    accent2: d.accent2,
    layout: JSON.stringify(d.layout),
    pages: JSON.stringify(d.pages),
    features: JSON.stringify(d.features),
    languages: JSON.stringify(d.languages),
    objective: d.objective,
    deadline: d.deadline,
    domain: d.domain,
    sector: d.sector,
    current_site: d.currentSite,
    inspiration: d.inspiration,
    site_price: sitePrice(d.plan),
    monthly_price: SUBSCRIPTIONS[d.plan].monthly,
    billing: d.billing,
    sub_wanted: 1,
  };
}

/** The values of a new `clients` row (id, verified and created_at are set by the caller). */
export function clientColumns(d: OrderData) {
  return { email: d.email, name: d.name, company: d.company, phone: d.phone, lang: d.lang };
}
