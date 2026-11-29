// What the admin space needs to organise the day: priorities, deadlines, project progress,
// who has the ball, and the look of each theme (shared by the preview board and the dossiers).
import { isPlan, PLANS } from './pricing';

export const HOUR = 3600000;
export const DAY = 24 * HOUR;

// ---------- priorities ----------

const BASE: Record<string, number> = {
  // a new request is one click for the founder, and the client's 48 h preview clock already runs
  urgent: 100, livraison: 82, demande: 80, final: 70, modification: 62, apercu: 52, info: 0,
};
const TIER_BONUS: Record<string, number> = { diamant: 15, opale: 8, quartz: 0 };

/** How long the founder has to act on a fiche, in hours (from the moment it arrives). */
export function slaHours(kind: string, plan?: string) {
  if (kind === 'urgent') return plan === 'diamant' ? 4 : 8;
  if (kind === 'livraison') return 12;
  if (kind === 'modification') return 24; // Tranquillité: every modification within 24 h
  if (kind === 'demande') return 24;
  return plan === 'diamant' ? 12 : plan === 'opale' ? 24 : 36;
}

export function priority(t: { kind: string; created_at: number; status?: string; stage?: string }, plan?: string) {
  // building a whole site takes 1 to 2 weeks (Quartz) or 2 to 4 weeks (Opale, Diamant)
  const hours = t.stage === 'agents' && t.kind === 'final' ? (plan === 'quartz' ? 14 : 28) * 24 : slaHours(t.kind, plan);
  const due = t.created_at + hours * HOUR;
  const late = Date.now() > due;
  const age = Math.min(10, (Date.now() - t.created_at) / (6 * HOUR));
  let score = (BASE[t.kind] ?? 40) + (TIER_BONUS[plan || ''] ?? 0) + age + (late ? 30 : 0);
  // the founder's own fiches (a click) come before the agents' work, which runs on its own
  if (t.stage && t.stage !== 'agents') score += 25;
  if (t.status === 'plus_tard') score -= 60;
  return { score, due, late };
}

export function dueLabel(due: number) {
  const ms = due - Date.now();
  const h = Math.round(Math.abs(ms) / HOUR);
  const txt = h >= 48 ? `${Math.round(h / 24)} j` : `${Math.max(1, h)} h`;
  return ms >= 0 ? `reste ${txt}` : `en retard de ${txt}`;
}

export const agoLabel = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 60 ? `il y a ${Math.max(0, m)} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`;
};

export const KIND_LABEL: Record<string, string> = {
  urgent: 'Problème signalé', demande: 'Nouvelle demande', apercu: 'Aperçu gratuit', final: 'Site complet',
  livraison: 'Mise en ligne', modification: 'Modification', info: 'Info',
};
export const KIND_ICON: Record<string, string> = {
  urgent: '🚨', demande: '📥', apercu: '💎', final: '🛠️', livraison: '🚀', modification: '✏️', info: '✨',
};

/** What happens when the founder clicks "Valider", per kind of fiche. */
export const ON_VALIDATE: Record<string, string> = {
  demande: 'La demande est acceptée : les agents commencent l\'aperçu gratuit.',
  apercu: 'Le client reçoit l\'aperçu dans son espace, avec un e-mail. S\'il l\'aime, l\'acompte de 50 % lui est demandé.',
  final: 'Le client reçoit son site complet pour vérification (2 séries de corrections incluses), puis le solde lui est demandé.',
  livraison: 'Le site passe « En ligne » : le client reçoit son lien et son guide ; Tranquillité démarre s\'il l\'a choisie.',
  modification: 'Le client est prévenu par e-mail que sa modification est en ligne.',
};

// ---------- project progress ----------

export type Who = 'toi' | 'client' | 'agents' | 'fini';

const PROGRESS: Record<string, [number, Who, string]> = {
  brouillon: [3, 'client', 'Confirmer son e-mail'],
  demande: [10, 'toi', 'Accepter la demande'],
  changement_apercu: [20, 'agents', 'Ajuster l\'aperçu'],
  apercu_pret: [28, 'client', 'Regarder l\'aperçu et décider'],
  apercu_valide: [35, 'client', 'Payer l\'acompte'],
  en_finalisation: [50, 'agents', 'Construire toutes les pages'],
  final_corrections: [70, 'agents', 'Appliquer les corrections'],
  final_pret: [78, 'client', 'Vérifier le site complet'],
  final_valide: [86, 'client', 'Payer le solde'],
  mise_en_ligne: [94, 'agents', 'Publier le site'],
  livre: [100, 'fini', 'Abonnement en cours'],
};

/** Progress of a project, refined by its open tasks (agents at work, fiche waiting for you). */
export function progress(p: any, openTasks: any[] = []) {
  let [pct, who, next] = PROGRESS[p.status] || [0, 'toi' as Who, ''];
  const mine = openTasks.filter((t) => t.project_id === p.id && t.kind !== 'urgent' && t.kind !== 'modification');
  if (mine.some((t) => t.stage === 'validation')) { who = 'toi'; next = 'Valider le travail rendu'; pct = Math.min(99, pct + 6); }
  else if (mine.some((t) => t.stage === 'agents')) {
    who = 'agents';
    if (mine.some((t) => t.status === 'en_cours')) pct = Math.min(99, pct + 4);
    if (p.status === 'demande') next = 'Créer l\'aperçu gratuit';
  }
  return { pct, who, next };
}

export const WHO_LABEL: Record<Who, string> = { toi: 'À toi', client: 'Au client', agents: 'Aux agents', fini: 'Terminé' };

// ---------- themes: palettes, fonts and photos (preview board, dossiers, configurator) ----------

export const THEME_LOOK: Record<string, { colors: [string, string][]; font: string; fontName: string; sample: string; photos: string[]; dir: string }> = {
  lumen: {
    colors: [['Crème', '#f6efe4'], ['Sable', '#e7c9a5'], ['Terracotta', '#c8693f'], ['Moka', '#3b2a20']],
    font: "'Fraunces', Georgia, serif", fontName: 'Fraunces', sample: 'Brunch du dimanche', dir: 'cafe',
    photos: ['hero', 'salle', 'comptoir', 'latte', 'benedict', 'toast', 'cafes', 'oeufs'],
  },
  nacre: {
    colors: [['Nacre', '#f4e1dc'], ['Poudre', '#e9cfc4'], ['Or doux', '#c9a96e'], ['Vert profond', '#1f3b33']],
    font: "'Cormorant Garamond', Georgia, serif", fontName: 'Cormorant Garamond', sample: 'Votre beauté, simplement', dir: 'coiffure',
    photos: ['hero', 'salon', 'brushing', 'boucles', 'ciseaux', 'ondulations', 'bac', 'fer'],
  },
  chene: {
    colors: [['Lin', '#f2efe9'], ['Chêne', '#c9a46b'], ['Noyer', '#6d5a43'], ['Anthracite', '#2b2b2b']],
    font: "'Archivo', 'Arial Narrow', sans-serif", fontName: 'Archivo', sample: 'MENUISERIE SUR MESURE', dir: 'artisan',
    photos: ['hero', 'atelier', 'cuisine-bois', 'escalier', 'cuisine-ilot', 'cage-escalier', 'cuisine-claire', 'escalier-suspendu'],
  },
};
export const themeLook = (id: string) => THEME_LOOK[id] || THEME_LOOK.lumen;
export const themePhotos = (id: string) => { const t = themeLook(id); return t.photos.map((n) => `/img/demos/${t.dir}/${n}.webp`); };

// colour words a client may type in the configurator ("beige et doré")
const WORDS: [RegExp, string, string][] = [
  [/beige/i, 'Beige', '#e8dcc8'], [/cr[eè]me/i, 'Crème', '#f6efe4'], [/dor[ée]|\bor\b/i, 'Doré', '#c9a24a'],
  [/noir/i, 'Noir', '#1d1b22'], [/blanc/i, 'Blanc', '#fbfaf7'], [/gris/i, 'Gris', '#9a97a3'], [/rose/i, 'Rose', '#e8a7bf'],
  [/rouge/i, 'Rouge', '#b8323a'], [/bordeaux/i, 'Bordeaux', '#6e1f2f'], [/orange/i, 'Orange', '#e07b39'],
  [/jaune/i, 'Jaune', '#f0c93d'], [/vert/i, 'Vert', '#2f6b4f'], [/olive/i, 'Olive', '#7a7a3a'], [/bleu/i, 'Bleu', '#2d5d9b'],
  [/turquoise/i, 'Turquoise', '#2aa3a0'], [/violet|mauve|lavande/i, 'Lavande', '#9f8ad6'], [/marron|brun|chocolat/i, 'Brun', '#5a3b28'],
  [/terracotta/i, 'Terracotta', '#c8693f'], [/bois|ch[eê]ne/i, 'Bois', '#c9a46b'], [/argent/i, 'Argent', '#c4c6cc'],
];

/** The palette of a project: the colours the client named, completed by the theme's palette. */
export function palette(themeId: string, wish?: string | null): [string, string][] {
  const named = WORDS.filter(([re]) => re.test(wish || '')).map(([, n, h]) => [n, h] as [string, string]);
  const base = themeLook(themeId).colors;
  return [...named, ...base].slice(0, 4);
}

export function hexInfo(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const k = 1 - Math.max(r, g, b) / 255;
  const c = k >= 1 ? 0 : Math.round(((1 - r / 255 - k) / (1 - k)) * 100);
  const m = k >= 1 ? 0 : Math.round(((1 - g / 255 - k) / (1 - k)) * 100);
  const y = k >= 1 ? 0 : Math.round(((1 - b / 255 - k) / (1 - k)) * 100);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return { rgb: `${r}, ${g}, ${b}`, cmyk: `${c}, ${m}, ${y}, ${Math.round(k * 100)}`, dark: lum < 0.55, lum };
}

/** Readable colours for a board: the darkest for text and buttons, the client's colour (or the theme's) as accent. */
export function inkAndAccent(themeId: string, wish?: string | null) {
  const all = [...palette(themeId, wish), ...themeLook(themeId).colors];
  const ink = all.reduce((a, b) => (hexInfo(b[1]).lum < hexInfo(a[1]).lum ? b : a))[1];
  const named = palette(themeId, wish).find(([, h]) => { const l = hexInfo(h).lum; return l > 0.2 && l < 0.8; });
  return { ink: hexInfo(ink).lum < 0.35 ? ink : '#1d1b22', accent: named?.[1] || themeLook(themeId).colors[2][1] };
}

export const planName = (p: string) => (isPlan(p) ? PLANS[p].name : p);
