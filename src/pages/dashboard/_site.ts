// Helpers of the client space (/dashboard/*): which version of the site to show in the live preview,
// what the client should do next, money totals and readable labels. Pure: no Astro, no database.
// The leading "_" keeps this file out of the routes.
import { deposit, balance, FREE_CORRECTIONS, FREE_PREVIEW_CHANGES, PLANS, isPlan } from '../../lib/pricing.ts';

const NB = ' ';

// ---------- the live preview ----------

export type VersionId = 'apercu' | 'final' | 'en-ligne';
export interface SiteVersion { id: VersionId; label: string; url: string; note: string }

const BEFORE_PREVIEW = ['brouillon', 'demande'];
const FINAL_STAGE = ['final_corrections', 'final_pret', 'final_valide', 'mise_en_ligne'];

/**
 * A link that may go into an iframe or an href: http(s) only, or a path of this site.
 * A link to the studio itself becomes a path, so the preview opens on the same origin
 * (the session cookie follows, and it also works on a local copy).
 */
export function safeSiteUrl(url: unknown, studioOrigins: string[] = []): string {
  const u = String(url ?? '').trim();
  if (!u) return '';
  if (u.startsWith('/') && !u.startsWith('//')) return u;
  let parsed: URL;
  try { parsed = new URL(u); } catch { return ''; }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
  const hosts = studioOrigins.map((o) => { try { return new URL(o).host; } catch { return ''; } }).filter(Boolean);
  if (hosts.includes(parsed.host)) return `${parsed.pathname}${parsed.search}${parsed.hash}` || '/';
  return parsed.href;
}

/** The versions of the site the client can look at, oldest first. */
export function siteVersions(p: any, studioOrigins: string[] = []): SiteVersion[] {
  const out: SiteVersion[] = [];
  const preview = safeSiteUrl(p?.preview_url, studioOrigins);
  const final = safeSiteUrl(p?.final_url, studioOrigins);
  const live = safeSiteUrl(p?.live_url, studioOrigins);
  if (preview && !BEFORE_PREVIEW.includes(p.status)) {
    out.push({
      id: 'apercu', label: 'Aperçu', url: preview,
      note: p.status === 'changement_apercu'
        ? `Version actuelle de votre aperçu. La version ajustée la remplace dès qu'elle est prête.`
        : 'La page d\'accueil de votre futur site, avec votre style, vos couleurs et vos textes de départ.',
    });
  }
  if (final && (FINAL_STAGE.includes(p.status) || p.status === 'livre')) {
    out.push({
      id: 'final', label: 'Site final', url: final,
      note: p.status === 'final_corrections'
        ? 'Version que vous avez relue. La version corrigée la remplace dès qu\'elle est prête.'
        : 'Toutes les pages de votre site, avant la mise en ligne.',
    });
  }
  if (live) out.push({ id: 'en-ligne', label: 'En ligne', url: live, note: 'Votre site tel que vos clients le voient.' });
  return out;
}

/** The version that matches where the project stands (the last one the client has to look at). */
export function currentVersion(p: any, versions: SiteVersion[]): SiteVersion | null {
  const by = (id: VersionId) => versions.find((v) => v.id === id) || null;
  if (p?.status === 'livre') return by('en-ligne') || by('final') || by('apercu');
  if (FINAL_STAGE.includes(p?.status)) return by('final') || by('apercu');
  return by('apercu') || versions[versions.length - 1] || null;
}

// ---------- money ----------

export const isOneTime = (x: any) => x?.kind !== 'abonnement';
const live = (x: any) => x?.status !== 'annule';

/** The website (paid once) and its extra correction rounds, kept apart from Tranquillité. */
export function purchaseTotals(p: any, payments: any[]) {
  const site = Number(p?.site_price) || 0;
  const rows = payments.filter((x) => isOneTime(x) && live(x));
  const paid = rows.filter((x) => x.status === 'paye').reduce((n, x) => n + (Number(x.amount) || 0), 0);
  const paidSite = rows.filter((x) => x.status === 'paye' && (x.kind === 'acompte' || x.kind === 'solde' || x.kind === 'upgrade')).reduce((n, x) => n + (Number(x.amount) || 0), 0);
  const due = rows.filter((x) => x.status === 'en_attente').reduce((n, x) => n + (Number(x.amount) || 0), 0);
  return {
    site,
    paid,
    due,
    left: Math.max(0, site - paidSite),
    pct: site ? Math.min(100, Math.round((paidSite / site) * 100)) : 0,
    deposit: deposit(site),
    balance: balance(site),
    pending: rows.filter((x) => x.status === 'en_attente'),
  };
}

export type ScheduleState = 'paye' | 'en_attente' | 'a_venir';
export interface ScheduleRow { key: string; label: string; when: string; amount: number; state: ScheduleState; pay: any | null }

/** Deposit, balance and any extra correction round, in the order they are asked. */
export function purchaseSchedule(p: any, payments: any[]): ScheduleRow[] {
  const site = Number(p?.site_price) || 0;
  const rows = payments.filter((x) => isOneTime(x) && live(x));
  const find = (kind: string) => rows.find((x) => x.kind === kind && x.status === 'paye') || rows.find((x) => x.kind === kind) || null;
  const state = (pay: any): ScheduleState => (pay ? (pay.status === 'paye' ? 'paye' : 'en_attente') : 'a_venir');
  const acompte = find('acompte');
  const solde = find('solde');
  const out: ScheduleRow[] = [
    { key: 'acompte', label: `Acompte de 50${NB}%`, when: 'À la validation de votre aperçu', amount: acompte?.amount ?? deposit(site), state: state(acompte), pay: acompte },
    { key: 'solde', label: `Solde de 50${NB}%`, when: 'À la validation de votre site final, avant la mise en ligne', amount: solde?.amount ?? balance(site), state: state(solde), pay: solde },
  ];
  rows.filter((x) => x.kind === 'correction').forEach((x, i) => out.push({
    key: x.id, label: `Série de corrections supplémentaire${rows.filter((y) => y.kind === 'correction').length > 1 ? ` n°${NB}${i + 1}` : ''}`,
    when: `Au-delà des ${FREE_CORRECTIONS} séries incluses`, amount: x.amount, state: state(x), pay: x,
  }));
  // a move up a plan: the difference of the site prices (spec §10)
  rows.filter((x) => x.kind === 'upgrade').forEach((x) => out.push({
    key: x.id, label: `Passage en ${isPlan(x.plan_to) ? PLANS[x.plan_to].name : 'formule supérieure'}`,
    when: 'Différence de prix du site', amount: x.amount, state: state(x), pay: x,
  }));
  return out;
}

// ---------- what to do now ----------

export type ActionIcon = 'wait' | 'eye' | 'card' | 'build' | 'rocket' | 'globe';
export interface NextAction {
  /** who has the ball: the client (something to do) or the studio */
  owner: 'client' | 'studio';
  /** line above the title when "who has the ball" does not apply (the site is delivered) */
  eyebrow?: string;
  icon: ActionIcon;
  title: string;
  text: string;
  cta?: { href: string; label: string };
  second?: { href: string; label: string };
}

/** The single next step shown first on the overview. Pending payments are added by the page. */
export function nextAction(p: any, hasPending: boolean): NextAction {
  const s = p?.status;
  const left = (free: number, used: number) => Math.max(0, free - (used || 0));
  switch (s) {
    case 'brouillon':
    case 'demande':
      return {
        owner: 'studio', icon: 'wait', title: 'Nous préparons votre aperçu gratuit',
        text: `Vous recevez un e-mail dès qu'il est prêt, sous 48${NB}h. En attendant, vous pouvez déjà nous envoyer votre logo et vos photos.`,
        cta: { href: '/dashboard/projet#contenus', label: 'Envoyer mes contenus' },
      };
    case 'changement_apercu':
      return {
        owner: 'studio', icon: 'wait', title: 'Nous ajustons votre aperçu',
        text: `Votre demande est entre nos mains. La nouvelle version arrive dans votre espace, avec un e-mail.`,
        cta: { href: '/dashboard/projet', label: 'Revoir la version actuelle' },
      };
    case 'apercu_pret': {
      const n = left(FREE_PREVIEW_CHANGES, p.preview_changes);
      return {
        owner: 'client', icon: 'eye', title: 'Votre aperçu est prêt',
        text: `Parcourez-le sur ordinateur et sur mobile. S'il vous convient, validez-le${NB}: nous créons alors toutes vos pages. ${n ? `Vous pouvez aussi demander ${n > 1 ? `${n} ajustements gratuits` : 'un dernier ajustement gratuit'}.` : ''}`.trim(),
        cta: { href: '/dashboard/projet', label: 'Découvrir mon aperçu' },
      };
    }
    case 'apercu_valide':
      return {
        owner: 'client', icon: 'card', title: 'Réglez l\'acompte pour lancer la création',
        text: `Dès réception de l'acompte de 50${NB}%, nous construisons toutes les pages de votre site.`,
        ...(hasPending ? {} : { cta: { href: '/dashboard/factures', label: 'Voir mes paiements' } }),
      };
    case 'en_finalisation':
      return {
        owner: 'studio', icon: 'build', title: 'Nous construisons votre site',
        text: 'Toutes vos pages prennent forme. Vos photos, votre logo et vos textes nous aident à aller plus vite.',
        cta: { href: '/dashboard/projet#contenus', label: 'Envoyer mes contenus' },
      };
    case 'final_corrections':
      return {
        owner: 'studio', icon: 'build', title: 'Vos corrections sont en cours',
        text: 'La nouvelle version arrive dans votre espace, avec un e-mail.',
        cta: { href: '/dashboard/projet', label: 'Revoir la version actuelle' },
      };
    case 'final_pret': {
      const n = left(FREE_CORRECTIONS, p.corrections_used);
      return {
        owner: 'client', icon: 'eye', title: 'Votre site est prêt à vérifier',
        text: `Parcourez chaque page, sur ordinateur et sur mobile, puis validez-le. ${n ? `${n > 1 ? `${n} séries de corrections sont encore incluses` : 'Une série de corrections est encore incluse'}.` : 'Les séries de corrections incluses sont utilisées.'}`,
        cta: { href: '/dashboard/projet', label: 'Vérifier mon site' },
      };
    }
    case 'final_valide':
      return {
        owner: 'client', icon: 'card', title: 'Réglez le solde pour la mise en ligne',
        text: `Dès réception du solde de 50${NB}%, nous publions votre site à votre nom.`,
        ...(hasPending ? {} : { cta: { href: '/dashboard/factures', label: 'Voir mes paiements' } }),
      };
    case 'mise_en_ligne':
      return {
        owner: 'studio', icon: 'rocket', title: 'Mise en ligne en cours',
        text: 'Nous publions votre site sur votre nom de domaine. Vous recevez le lien et votre guide par e-mail.',
        cta: { href: '/dashboard/projet#domaine', label: 'Vérifier mon nom de domaine' },
      };
    case 'livre':
    default:
      return {
        owner: 'client', eyebrow: 'Site livré', icon: 'globe', title: 'Votre site est en ligne',
        text: 'Il vous appartient. Retrouvez-le, avec vos accès, dans Mon site.',
        cta: { href: '/dashboard/projet', label: 'Voir mon site' },
      };
  }
}

// ---------- labels ----------

export const HERO_LABEL: Record<string, string> = { split: 'Image et texte côte à côte', bleed: 'Grande image en plein écran', center: 'Titre centré' };
export const SHAPE_LABEL: Record<string, string> = { square: 'Angles droits', soft: 'Angles adoucis', round: 'Angles arrondis' };
export const MOOD_LABEL: Record<string, string> = { calme: 'Calme, animations discrètes', vive: 'Vive, plus d\'animations' };
/** Themes that may not have a card in pricing.ts yet. */
export const THEME_FALLBACK: Record<string, { name: string; mood: string }> = {
  lumen: { name: 'Lumen', mood: 'Chaleureux' },
  nacre: { name: 'Nacre', mood: 'Élégant' },
  chene: { name: 'Chêne', mood: 'Brut et solide' },
  canopee: { name: 'Canopée', mood: 'Lumineux et végétal' },
};

/** "il y a 3 h", "hier", "le 12 mars" (non-breaking spaces before the units). */
export function agoFr(ms: number, nowMs = Date.now()): string {
  const m = Math.max(1, Math.round((nowMs - ms) / 60000));
  if (m < 60) return `il y a ${m}${NB}min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h}${NB}h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'hier';
  if (d < 7) return `il y a ${d}${NB}jours`;
  return `le ${new Date(ms).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' })}`;
}

/** "12 mars 2027" in Brussels time. */
export const dayFr = (ms: number | null | undefined) =>
  ms ? new Date(ms).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' }) : '';

/** File sizes in French: "820 Ko", "3,4 Mo". */
export const sizeFr = (n: number) =>
  n >= 1048576 ? `${(n / 1048576).toLocaleString('fr-BE', { maximumFractionDigits: 1 })}${NB}Mo` : `${Math.max(1, Math.ceil(n / 1024))}${NB}Ko`;
