// Accueil « La rue » : une seule scène fixe, un seul espaceur, des fenêtres de texte posées sur la rue.
// Le défilement pilote la caméra (le long de la rue), l'opacité des textes, la maquette dans la vitrine,
// les lampadaires des étapes et la carte de navigation. Rien d'autre ne bouge dans le document.
import { VISITOR_WINDOW, type TradeId } from './constants';
import type { Street } from './scene';

type Trade = {
  id: TradeId; metier: string; brand: string; domain: string; nav: [string, string, string]; kicker: string;
  titles: Record<string, string>; text: string; button: string; image: string; imageAlt: string;
  items: { name: string; meta: string }[];
  theme: { bg: string; bg2: string; ink: string; muted: string; accent: string; accentInk: string; font: string; weight: number };
};

const LANGS = ['fr', 'nl', 'en', 'es', 'pt', 'it'] as const;
const LANG_LABEL: Record<string, string> = { fr: 'FR', nl: 'NL', en: 'EN', es: 'ES', pt: 'PT', it: 'IT' };

// ── La piste (en hauteurs d'écran) ───────────────────────────
const TRACK = 11.8;
type Key = { t: number; p: [number, number, number]; l: [number, number, number] };
const W = VISITOR_WINDOW;
const KEYS_DESKTOP: Key[] = [
  { t: 0, p: [-31, 3.4, 13.5], l: [2, 5.2, 0] },
  { t: 1.25, p: [4, 2.3, 13.6], l: [21, 3.2, 0] },
  { t: 2.3, p: [W.x, 1.8, 11.2], l: [W.x, 2.9, 0] },
  { t: 2.9, p: [W.x, 1.8, 10.4], l: [W.x, 2.8, 0] },
  { t: 3.6, p: [W.x, W.y, 4.15], l: [W.x, W.y, 0] },
  { t: 5.1, p: [W.x, W.y, 4.0], l: [W.x, W.y, 0] },
  { t: 5.85, p: [33, 1.9, 12.6], l: [37, 2.6, 0] },
  { t: 7.0, p: [31, 2.4, 17], l: [39, 3.3, 0] },
  { t: 7.5, p: [34, 2.4, 17], l: [42, 3.3, 0] },
  { t: 8.6, p: [73, 2.0, 13.2], l: [74, 3.0, 0] },
  { t: 10.2, p: [80, 2.6, 17.5], l: [88, 3.4, 0] },
  { t: 11.1, p: [74, 12.5, 15], l: [30, 3, 0] },
  { t: 11.8, p: [74, 12.5, 15], l: [30, 3, 0] },
];
// Téléphone : on recule pour garder les façades lisibles en portrait, et la maquette quitte la vitrine pour l'écran.
const KEYS_MOBILE: Key[] = KEYS_DESKTOP.map((k) => {
  if (k.t === 3.6 || k.t === 5.1) return { ...k, p: [W.x, W.y + 0.3, 7.2], l: [W.x, W.y + 0.3, 0] };
  if (k.t >= 11.1) return { ...k, p: [62, 13, 19], l: [27, 3, 0] };
  return { ...k, p: [k.p[0], k.p[1] + 0.4, k.p[2] + (k.t === 0 ? 1 : 3.5)] };
});

const WAYPOINTS = [
  { id: 'rue', t: 0 },
  { id: 'enseigne', t: 2.3 },
  { id: 'vitrine', t: 3.7 },
  { id: 'vitrines', t: 6.7 },
  { id: 'prix', t: 8.3 },
  { id: 'etapes', t: 9.75 },
  { id: 'ouvert', t: 11.2 },
];
const PEAK = { from: 3.55, to: 5.1 };

// ── aides
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (u: number) => { const s = u * u * (3 - 2 * u); return u * 0.35 + s * 0.65; };
function camAt(keys: Key[], t: number) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = ease(clamp((t - a.t) / (b.t - a.t)));
  const lerp = (x: number[], y: number[]) => x.map((v, k) => v + (y[k] - v) * u) as [number, number, number];
  return { p: lerp(a.p, b.p), l: lerp(a.l, b.l) };
}
/** Fenêtre de texte : rampe d'entrée, plateau, rampe de sortie (en unités de piste). */
function windowOpacity(t: number, a: number, b: number, rin = 0.3, rout = 0.3) {
  if (t < a || t > b) return 0;
  return Math.min(clamp((t - a) / rin), clamp((b - t) / rout));
}
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/** Recule la caméra du pic pour que la vitrine occupe ~70 % de la largeur et ~62 % de la hauteur de l'écran. */
function fitPeak(keys: Key[], fovDeg: number, aspect: number, mobile: boolean): Key[] {
  if (mobile) return keys;
  const v = (fovDeg * Math.PI) / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  const d = Math.max(W.w / 0.7 / (2 * Math.tan(h / 2)), W.h / 0.62 / (2 * Math.tan(v / 2)));
  return keys.map((k) => (k.t === 3.6 || k.t === 5.1 ? { ...k, p: [W.x, W.y, W.z + d + (k.t === 5.1 ? -0.15 : 0)] } : k));
}

export async function mountRue() {
  const root = document.querySelector<HTMLElement>('[data-rue]');
  if (!root) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobileQ = matchMedia('(max-width: 760px), (pointer: coarse)');
  const trades: Trade[] = JSON.parse(document.getElementById('trades-data')!.textContent || '[]');
  const spacer = root.querySelector<HTMLElement>('[data-rue-spacer]')!;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-rue-canvas]')!;
  const copies = [...root.querySelectorAll<HTMLElement>('[data-win]')].map((el) => {
    const [a, b] = el.dataset.win!.split(' ').map(Number);
    return { el, a, b, hero: el.dataset.win === '0 1.0' };
  });
  const mapLinks = [...document.querySelectorAll<HTMLAnchorElement>('[data-wp]')];
  const mapDot = document.querySelector<HTMLElement>('[data-map-dot]');
  const nameInput = root.querySelector<HTMLInputElement>('[data-name]')!;
  const tradeBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-trade]')];
  const mock = root.querySelector<HTMLElement>('[data-mock]')!;
  const stageItems = [...root.querySelectorAll<HTMLElement>('[data-stage]')];
  const ctas = [...document.querySelectorAll<HTMLAnchorElement>('[data-cta]')];
  const nameSlots = [...document.querySelectorAll<HTMLElement>('[data-name-slot]')];
  const lampItems = [...root.querySelectorAll<HTMLElement>('[data-lamp]')];

  // ── état du visiteur
  let name = '';
  let trade: Trade = trades[0];
  try {
    const saved = JSON.parse(sessionStorage.getItem('opal-rue') || 'null');
    if (saved?.name) name = String(saved.name).slice(0, 28);
    if (saved?.trade) trade = trades.find((t) => t.id === saved.trade) || trade;
  } catch { /* stockage indisponible */ }
  nameInput.value = name;

  // la scène 3D arrive après (chargée en arrière-plan) : la page se lit et défile tout de suite
  let street: Street | null = null;

  // ── mesures
  let vh = innerHeight, vw = innerWidth;
  let keys = mobileQ.matches ? KEYS_MOBILE : KEYS_DESKTOP;
  function layout() {
    vh = innerHeight || document.documentElement.clientHeight || 800;
    vw = innerWidth || document.documentElement.clientWidth || 1200;
    spacer.style.height = `${Math.round((TRACK + 1) * vh)}px`;
    street?.resize(vw, vh);
    keys = fitPeak(mobileQ.matches ? KEYS_MOBILE : KEYS_DESKTOP, street?.camera.fov ?? 42, vw / vh, mobileQ.matches);
  }
  layout();
  addEventListener('resize', layout);
  // la rue n'apparaît qu'une fois ses shaders compilés (le fond peint en CSS la remplace jusque-là)
  async function loadStreet() {
    let s: Street | null = null;
    try {
      const { createStreet } = await import('./scene');
      s = createStreet(canvas, { mobile: mobileQ.matches, reduce });
    } catch { s = null; }
    if (!s) { root!.classList.add('rue--flat'); return; }
    s.resize(vw, vh);
    keys = fitPeak(mobileQ.matches ? KEYS_MOBILE : KEYS_DESKTOP, s.camera.fov, vw / vh, mobileQ.matches);
    const c = camAt(keys, scrollY / vh);
    s.camera.position.set(...c.p); s.camera.lookAt(...c.l);
    s.setName(name.trim() || 'Votre nom ici'); s.setTrade(trade.id);
    await s.ready;
    street = s;
    root!.classList.add('rue--3d');
  }
  addEventListener('load', layout);
  document.fonts?.ready.then(layout);

  // ── le nom et le métier suivent le visiteur jusqu'à la commande
  function applyVisitor() {
    const display = name.trim() || trade.brand;
    street?.setName(name.trim() || 'Votre nom ici');
    street?.setTrade(trade.id);
    nameSlots.forEach((s) => { s.textContent = name.trim() || s.dataset.nameSlot || 'Votre commerce'; });
    tradeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.trade === trade.id)));
    renderMock(display);
    const q = new URLSearchParams({ metier: trade.metier });
    if (name.trim()) q.set('nom', name.trim());
    ctas.forEach((a) => { a.href = `/commander?${q}`; });
    try { sessionStorage.setItem('opal-rue', JSON.stringify({ name, trade: trade.id })); } catch { /* rien */ }
  }
  nameInput.addEventListener('input', () => { name = nameInput.value.slice(0, 28); applyVisitor(); });
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goTo('vitrine'); } });
  tradeBtns.forEach((b) => b.addEventListener('click', () => { trade = trades.find((t) => t.id === b.dataset.trade) || trade; applyVisitor(); }));

  // ── la maquette dans la vitrine
  const m = {
    url: mock.querySelector<HTMLElement>('[data-m-url]')!,
    brand: mock.querySelector<HTMLElement>('[data-m-brand]')!,
    nav: mock.querySelector<HTMLElement>('[data-m-nav]')!,
    kicker: mock.querySelector<HTMLElement>('[data-m-kicker]')!,
    title: mock.querySelector<HTMLElement>('[data-m-title]')!,
    text: mock.querySelector<HTMLElement>('[data-m-text]')!,
    button: mock.querySelector<HTMLElement>('[data-m-button]')!,
    img: mock.querySelector<HTMLImageElement>('[data-m-img]')!,
    items: mock.querySelector<HTMLElement>('[data-m-items]')!,
    langs: mock.querySelector<HTMLElement>('[data-m-langs]')!,
  };
  let currentLang = 'fr';
  function renderMock(display: string) {
    const th = trade.theme;
    mock.style.setProperty('--m-bg', th.bg); mock.style.setProperty('--m-bg2', th.bg2); mock.style.setProperty('--m-ink', th.ink);
    mock.style.setProperty('--m-muted', th.muted); mock.style.setProperty('--m-accent', th.accent); mock.style.setProperty('--m-accent-ink', th.accentInk);
    mock.style.setProperty('--m-font', th.font); mock.style.setProperty('--m-weight', String(th.weight));
    m.brand.textContent = display;
    m.nav.innerHTML = trade.nav.map((n) => `<span>${n}</span>`).join('');
    m.kicker.textContent = trade.kicker;
    m.title.textContent = trade.titles[currentLang];
    m.text.textContent = trade.text;
    m.button.textContent = trade.button;
    if (m.img.getAttribute('src') !== trade.image) { m.img.src = trade.image; m.img.alt = trade.imageAlt; }
    m.items.innerHTML = trade.items.map((it) => `<div><b>${it.name}</b><span>${it.meta}</span></div>`).join('');
    m.langs.innerHTML = LANGS.map((l) => `<i data-l="${l}">${LANG_LABEL[l]}</i>`).join('');
    m.url.dataset.domain = name.trim() ? `${slug(name) || 'votre-commerce'}.be` : trade.domain;
  }
  applyVisitor();

  let lastStage = -1;
  function updateMock(t: number) {
    const pk = clamp((t - PEAK.from) / (PEAK.to - PEAK.from));
    const stage = t < PEAK.from ? -1 : Math.min(5, Math.floor(pk * 6.2));
    if (stage !== lastStage) {
      lastStage = stage;
      mock.dataset.stage = String(stage);
      stageItems.forEach((el, i) => { el.classList.toggle('is-done', i < stage); el.classList.toggle('is-now', i === stage); });
    }
    // langues : la maquette passe par les six langues pendant la cinquième étape
    if (stage === 4) {
      const sub = clamp((pk * 6.2 - 4) / 1);
      const lang = LANGS[Math.min(5, Math.floor(sub * 6))];
      if (lang !== currentLang) { currentLang = lang; m.title.textContent = trade.titles[lang]; m.langs.querySelectorAll('i').forEach((i) => i.classList.toggle('on', i.dataset.l === lang)); }
    } else if (stage === 5 && currentLang !== 'fr') { currentLang = 'fr'; m.title.textContent = trade.titles.fr; m.langs.querySelectorAll('i').forEach((i) => i.classList.toggle('on', i.dataset.l === 'fr')); }
    // l'adresse se tape à la dernière étape
    const domain = m.url.dataset.domain || '';
    const typed = stage >= 5 ? domain.slice(0, Math.ceil(clamp((pk * 6.2 - 5) / 0.6) * domain.length)) : '';
    if (m.url.textContent !== typed) m.url.textContent = typed;

    // position : collée à la vitrine (ordinateur), puis détachée en carte au centre (téléphone)
    const op = windowOpacity(t, PEAK.from - 0.3, PEAK.to + 0.35, 0.3, 0.35);
    mock.style.opacity = String(op);
    mock.style.visibility = op > 0.01 ? 'visible' : 'hidden';
    mock.inert = op < 0.5;
    if (op > 0.01) {
      let rect = street ? street.windowRect(vw, vh) : { left: vw * 0.1, top: vh * 0.18, width: vw * 0.8, height: vh * 0.56 };
      if (mobileQ.matches || !street) {
        const tw = Math.min(vw - 28, 430), tht = Math.min(vh * 0.62, 620);
        const target = { left: (vw - tw) / 2, top: vh * 0.16, width: tw, height: tht };
        const k = clamp((t - (PEAK.from - 0.25)) / 0.4);
        rect = { left: rect.left + (target.left - rect.left) * k, top: rect.top + (target.top - rect.top) * k, width: rect.width + (target.width - rect.width) * k, height: rect.height + (target.height - rect.height) * k };
      }
      mock.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
      mock.style.width = `${rect.width}px`;
      mock.style.height = `${rect.height}px`;
    }
  }

  // ── navigation : la carte de la rue
  function goTo(id: string) {
    const wp = WAYPOINTS.find((w) => w.id === id);
    if (!wp) return;
    scrollTo({ top: wp.t * vh + 2, behavior: reduce ? 'auto' : 'smooth' });
  }
  mapLinks.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); goTo(a.dataset.wp!); document.querySelector('[data-menu]')?.removeAttribute('open'); }));
  document.querySelectorAll<HTMLAnchorElement>('[data-goto]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); goTo(a.dataset.goto!); }));
  if (location.hash) { const id = location.hash.slice(1); if (WAYPOINTS.some((w) => w.id === id)) setTimeout(() => goTo(id), 60); }

  // ── la boucle
  let target = scrollY / vh;
  let cur = target;
  let running = true;
  addEventListener('scroll', () => { target = clamp(scrollY / vh, 0, TRACK); }, { passive: true });
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) requestAnimationFrame(frame); });

  let lastWp = -1;
  function frame(now: number) {
    if (!running) return;
    cur = reduce ? target : cur + (target - cur) * 0.12;
    if (Math.abs(target - cur) < 0.0004) cur = target;
    const t = cur;
    root!.style.setProperty('--rue-t', (t / TRACK).toFixed(4));

    // textes
    for (const c of copies) {
      const o = c.hero ? (t < 0.55 ? 1 : clamp(1 - (t - 0.55) / 0.4)) : c.b >= TRACK ? clamp((t - c.a) / 0.35) : windowOpacity(t, c.a, c.b);
      c.el.style.opacity = o.toFixed(3);
      c.el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
      c.el.style.transform = reduce ? '' : `translate3d(0, ${(1 - o) * (t < (c.a + c.b) / 2 ? 2 : -2)}vh, 0)`;
      c.el.inert = o < 0.5;
    }
    // carte
    let wpi = 0;
    WAYPOINTS.forEach((w, i) => { if (t >= w.t - 0.35) wpi = i; });
    if (wpi !== lastWp) {
      lastWp = wpi;
      mapLinks.forEach((a) => a.setAttribute('aria-current', String(a.dataset.wp === WAYPOINTS[wpi].id)));
      root!.dataset.wp = WAYPOINTS[wpi].id;
    }
    if (mapDot) mapDot.style.setProperty('--p', (t / TRACK).toFixed(4));

    // lampadaires des étapes : un par étape, allumés à tour de rôle
    const lamps = [0, 1, 2, 3].map((i) => clamp((t - (9.15 + i * 0.32)) / 0.12));
    lampItems.forEach((el, i) => el.classList.toggle('is-on', lamps[i] > 0.5));

    updateMock(t);
    if (street) {
      // mouvement réduit : la caméra se pose directement sur l'étape en cours, sans travelling
      const camT = reduce ? WAYPOINTS[wpi].t : t;
      const c = camAt(keys, camT);
      street.camera.position.set(...c.p);
      street.camera.lookAt(...c.l);
      street.setSteps(lamps);
      street.setInterior(clamp((t - (PEAK.from + (PEAK.to - PEAK.from) * 0.8)) / 0.25));
      street.setOpen(t > PEAK.from + (PEAK.to - PEAK.from) * 0.85 ? 1 : 0);
      street.render(now);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  root.classList.add('rue--ready');
  loadStreet();
}
