// Accueil « Cité d'opale » : la coquille des scènes et l'entrée cinématique.
// - Une scène fixe (la cité en 3D, ou son image en CSS en mode léger) et cinq panneaux : un seul visible à la fois.
// - Chaque scène a son ancre (#concepts…) : liens directs, retour arrière (history), flèches dans la navigation.
// - Entrée : une fois par session (sessionStorage), la caméra avance dans la brume (shared/mist-intro.ts),
//   puis l'interface apparaît. Bouton « Passer » et touche Échap. Mouvement réduit : rien de tout ça.
// - three.js et la cité sont importés à la demande, jamais dans ce script.
// L'état initial (scène, entrée, mode léger) est posé avant le premier affichage par le script en ligne de index.astro.
import type { City, SceneId } from './scene';

const SCENES: SceneId[] = ['accueil', 'concepts', 'realisations', 'offres', 'composer'];
const DIALOGS = ['faq', 'contact', 'comparer'];
const OPAL = ['#c9b8f2', '#f3b9d8', '#a9ddf0', '#b5ebcf', '#f4df92'];
const SEEN = 'opal-cite-entree';
const ENTRY_MS = 3500;
const LOAD_LIMIT = 6000; // au-delà, l'entrée est abandonnée : l'interface ne fait pas attendre
const CAMERA_MS = 1600;

const isScene = (v: unknown): v is SceneId => SCENES.includes(v as SceneId);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const webgl2 = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

export function mountCite() {
  const root = document.documentElement;
  const stage = document.querySelector<HTMLElement>('[data-cite-stage]');
  const canvas = stage?.querySelector<HTMLCanvasElement>('canvas');
  const veil = document.querySelector<HTMLElement>('[data-cite-veil]');
  const skipBtn = document.querySelector<HTMLButtonElement>('[data-cite-skip]');
  const bar = document.querySelector<HTMLElement>('[data-cite-bar]');
  if (!stage || !canvas) return;
  root.classList.add('cite-live');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const sheet = matchMedia('(max-width: 899px) and (orientation: portrait)');
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  const lite = root.classList.contains('cite-lite') || reduce.matches || !!nav.connection?.saveData
    || (nav.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2 || !webgl2();
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 900;
  if (lite) root.classList.add('cite-lite');

  const sections = new Map(SCENES.map((id) => [id, document.getElementById(id)]));
  const baseTitle = document.title;
  let scene: SceneId = isScene(root.dataset.scene) ? root.dataset.scene : 'accueil';
  root.dataset.scene = scene;
  let city: City | null = null;
  let entering = root.classList.contains('cite-entering');
  let revealed = !entering;

  // ── navigation entre les scènes ─────────────────────────────
  const links = () => [...document.querySelectorAll<HTMLAnchorElement>('[data-scene-link]')];
  const sceneOf = (a: HTMLAnchorElement): SceneId | null => {
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname) return null;
    const h = url.hash.slice(1);
    if (!h) return a.hasAttribute('data-scene-link') ? 'accueil' : null;
    return isScene(h) ? h : null;
  };
  const urlFor = (id: SceneId) => (id === 'accueil' ? location.pathname + location.search : `#${id}`);
  const labelOf = (id: SceneId) => sections.get(id)?.getAttribute('data-scene-label') || '';

  function markNav() {
    links().forEach((a) => {
      if (sceneOf(a) === scene && a.closest('[data-cite-nav]')) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    // sur mobile, la scène active reste visible dans la bande de navigation
    const active = document.querySelector<HTMLElement>('[data-cite-nav] [aria-current="page"]');
    const strip = active?.closest<HTMLElement>('[data-cite-strip]');
    if (active && strip && strip.scrollWidth > strip.clientWidth) {
      const left = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
      strip.scrollTo({ left: Math.max(0, left), behavior: reduce.matches ? 'auto' : 'smooth' });
    }
  }

  // le centre de la zone où la cité reste visible : la caméra y cadre son sujet
  function focusPoint(): [number, number] {
    if (!revealed) return [0.5, 0.5];
    const panel = sections.get(scene)?.querySelector<HTMLElement>('[data-cite-panel]');
    const W = innerWidth, H = innerHeight, top = bar?.getBoundingClientRect().bottom ?? 0;
    if (!panel || !W || !H) return [0.5, 0.5];
    const r = panel.getBoundingClientRect();
    if (sheet.matches) {
      const bottom = clamp(r.top, top + 90, H);
      return [0.5, clamp((top + bottom) / 2 / H, 0.18, 0.5)];
    }
    const onLeft = r.left + r.width / 2 < W / 2;
    const fx = onLeft ? (r.right + W) / 2 / W : r.left / 2 / W;
    return [clamp(fx, 0.25, 0.78), clamp((top + H) / 2 / H, 0.5, 0.6)];
  }
  const refocus = (ms = 0) => { const [x, y] = focusPoint(); city?.setFocus(x, y, reduce.matches ? 0 : ms); };

  const timers = new WeakMap<HTMLElement, number>();
  function animateClass(el: HTMLElement, cls: string, ms: number) {
    window.clearTimeout(timers.get(el));
    el.classList.remove('is-entering', 'is-leaving');
    if (reduce.matches) return;
    void el.offsetWidth;
    el.classList.add(cls);
    timers.set(el, window.setTimeout(() => el.classList.remove(cls), ms));
  }

  function show(id: SceneId, opts: { push?: boolean; focus?: boolean } = {}) {
    const prev = sections.get(scene), next = sections.get(id);
    if (id === scene || !next) {
      if (opts.focus) focusTitle(next);
      return;
    }
    if (prev) animateClass(prev, 'is-leaving', 320);
    animateClass(next, 'is-entering', 760);
    root.dataset.scene = id;
    scene = id;
    next.querySelectorAll<HTMLElement>('[data-cite-scroll]').forEach((s) => (s.scrollTop = 0));
    if (opts.push) history.pushState({ scene: id }, '', urlFor(id));
    document.title = id === 'accueil' ? baseTitle : `${labelOf(id)} · Opal Creation Studio`;
    markNav();
    city?.goTo(id, reduce.matches ? 1 : CAMERA_MS);
    requestAnimationFrame(() => refocus(CAMERA_MS));
    if (opts.focus) focusTitle(next);
    shown(id);
  }
  function focusTitle(sec: HTMLElement | null | undefined) {
    sec?.querySelector<HTMLElement>('[data-scene-title]')?.focus({ preventScroll: true });
  }

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const t = e.target as Element | null;
    // un dialogue ouvert depuis le menu : le menu se referme
    const opener = t?.closest<HTMLElement>('[data-dialog-open]');
    if (opener) { closeMenu(opener); return; }
    const a = t?.closest<HTMLAnchorElement>('a[href]');
    if (!a || a.target === '_blank') return;
    const id = sceneOf(a);
    if (id) {
      e.preventDefault();
      closeMenu(a);
      if (!revealed) finishEntry();
      show(id, { push: id !== scene, focus: true });
      return;
    }
    const url = new URL(a.href, location.href);
    const d = url.hash.slice(1);
    if (url.pathname === location.pathname && DIALOGS.includes(d)) {
      e.preventDefault();
      closeMenu(a);
      openDialog(d);
    }
  });
  function closeMenu(el: Element) {
    const pop = el.closest<HTMLElement>('[popover]');
    if (pop && typeof pop.hidePopover === 'function') { try { pop.hidePopover(); } catch { /* déjà fermé */ } }
  }

  // flèches gauche / droite dans la navigation : la scène suit le focus
  document.querySelectorAll<HTMLElement>('[data-cite-nav]').forEach((navEl) => {
    navEl.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const items = [...navEl.querySelectorAll<HTMLAnchorElement>('[data-scene-link]')];
      const i = items.indexOf(document.activeElement as HTMLAnchorElement);
      if (i < 0) return;
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
      items[j].focus();
      const id = sceneOf(items[j]);
      if (id) show(id, { push: true });
    });
  });

  addEventListener('popstate', () => fromLocation());
  addEventListener('hashchange', () => fromLocation());
  function fromLocation() {
    const h = location.hash.slice(1);
    if (DIALOGS.includes(h)) { openDialog(h); return; }
    show(isScene(h) ? h : 'accueil');
  }

  // ── dialogues : FAQ, contact, comparatif ───────────────────
  function openDialog(id: string) {
    const d = document.getElementById(id);
    if (d instanceof HTMLDialogElement && !d.open && typeof d.showModal === 'function') d.showModal();
  }
  const dialogs = DIALOGS.map((id) => document.getElementById(id)).filter((d): d is HTMLDialogElement => d instanceof HTMLDialogElement);
  dialogs.forEach((d) => {
    d.addEventListener('close', () => {
      if (location.hash === `#${d.id}`) history.replaceState(history.state, '', urlFor(scene));
    });
  });
  // la cité se met en pause derrière un dialogue
  const mo = new MutationObserver(() => city?.setPaused(dialogs.some((d) => d.open)));
  dialogs.forEach((d) => mo.observe(d, { attributes: true, attributeFilter: ['open'] }));

  // ── réalisations : onglets, démo en direct, image de secours ─
  const demos = document.querySelector<HTMLElement>('[data-cite-demos]');
  const frame = demos?.querySelector<HTMLElement>('[data-device-frame]');
  const fallback = demos?.querySelector<HTMLElement>('[data-demo-fallback]');
  const checked = new Map<string, Promise<boolean>>();
  const available = (src: string) => {
    if (!checked.has(src)) {
      checked.set(src, fetch(src, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok).catch(() => false));
    }
    return checked.get(src)!;
  };
  let demoSrc = frame?.querySelector('iframe')?.getAttribute('src') || '';
  let demoShot = demos?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.dataset.shot || '';
  let demoName = demos?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.dataset.name || '';
  async function checkDemo() {
    if (!fallback || !demoSrc) return;
    const src = demoSrc, ok = await available(src);
    if (src !== demoSrc) return;
    fallback.hidden = ok;
    frame?.classList.toggle('is-missing', !ok);
    if (!ok) {
      const img = fallback.querySelector<HTMLImageElement>('img');
      if (img && demoShot) { img.src = demoShot; img.alt = `Capture de la page d'accueil de ${demoName}`; }
      const name = fallback.querySelector<HTMLElement>('[data-demo-name]');
      if (name) name.textContent = demoName;
    }
  }
  demos?.addEventListener('tabs:change', ((e: CustomEvent<{ tab: HTMLElement }>) => {
    const tab = e.detail?.tab;
    if (!tab?.dataset.src || !frame) return;
    demoSrc = tab.dataset.src;
    demoShot = tab.dataset.shot || '';
    demoName = tab.dataset.name || '';
    frame.dispatchEvent(new CustomEvent('device:src', { detail: { src: demoSrc, label: tab.dataset.label } }));
    frame.querySelector('iframe')?.setAttribute('title', `Démonstration en direct, site ${demoName}`);
    checkDemo();
  }) as EventListener);
  // « Revoir l'entrée » recharge la démo Diamant
  demos?.querySelectorAll<HTMLButtonElement>('[data-demo-replay]').forEach((b) => b.addEventListener('click', () => {
    if (!frame || !demoSrc) return;
    frame.dispatchEvent(new CustomEvent('device:src', { detail: { src: demoSrc, label: frame.querySelector('[data-device-url]')?.textContent || undefined } }));
    frame.querySelector('iframe')?.focus();
  }));
  let demosSeen = false;
  function shown(id: SceneId) {
    if (id !== 'realisations' || demosSeen || !frame) return;
    demosSeen = true;
    // sur un téléphone, la démo s'ouvre en vue mobile
    if (sheet.matches || innerWidth < 640) {
      requestAnimationFrame(() => frame.querySelector<HTMLButtonElement>('[data-device="mobile"]')?.click());
    }
    checkDemo();
  }

  // ── composer : le récapitulatif suit les choix ─────────────
  const compose = document.querySelector<HTMLFormElement>('[data-compose]');
  const summary = compose?.querySelector<HTMLElement>('[data-compose-summary]');
  const updateSummary = () => {
    if (!compose || !summary) return;
    const plan = compose.querySelector<HTMLInputElement>('input[name="pack"]:checked');
    const theme = compose.querySelector<HTMLInputElement>('input[name="theme"]:checked');
    if (!plan || !theme) return;
    summary.textContent = `${plan.dataset.name} · thème ${theme.dataset.name} · ${plan.dataset.price} en paiement unique`;
  };
  compose?.addEventListener('change', updateSummary);
  updateSummary();

  // ── l'entrée ───────────────────────────────────────────────
  let intro: { skip(): void } | null = null;
  let skipped = false;
  function markSeen() { try { sessionStorage.setItem(SEEN, '1'); } catch { /* navigation privée */ } }
  function finishEntry() {
    if (revealed) return;
    revealed = true;
    entering = false;
    markSeen();
    root.classList.remove('cite-entering');
    if (!reduce.matches) animateClass(root, 'is-revealing', 900);
    if (skipBtn && document.activeElement === skipBtn) focusTitle(sections.get(scene));
    requestAnimationFrame(() => refocus(1400));
  }
  function skip() {
    if (revealed && !intro) return;
    skipped = true;
    intro?.skip();
    if (!intro) veil?.classList.add('is-gone');
    finishEntry();
  }
  skipBtn?.addEventListener('click', skip);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !revealed) skip(); });
  if (entering) markSeen(); // un rechargement pendant l'entrée ne la rejoue pas

  addEventListener('resize', () => { city?.resize(); refocus(); });
  sheet.addEventListener('change', () => refocus(600));

  markNav();
  shown(scene);
  if (DIALOGS.includes(location.hash.slice(1))) openDialog(location.hash.slice(1));

  if (lite) {
    if (entering) {
      import('../../../shared/mist-intro')
        .then(({ mountMistIntro }) => mountMistIntro({ container: stage, colors: OPAL, lite: true, veil, onDone: finishEntry }))
        .catch(() => { veil?.classList.add('is-gone'); finishEntry(); });
    }
    return;
  }

  const started = performance.now();
  const giveUp = window.setTimeout(() => { if (!revealed) skip(); }, LOAD_LIMIT);
  const failed = () => {
    window.clearTimeout(giveUp);
    root.classList.add('cite-lite');
    if (!revealed) { veil?.classList.add('is-gone'); finishEntry(); }
  };

  Promise.all([import('./scene'), entering ? import('../../../shared/mist-intro') : Promise.resolve(null)])
    .then(async ([{ createCity }, mist]) => {
      const c = createCity(canvas, { mobile, bloom: !mobile });
      city = c;
      c.jump(scene);
      c.setFocus(...focusPoint());
      canvas.addEventListener('webglcontextlost', () => { c.setPaused(true); root.classList.remove('cite-3d'); failed(); }, { once: true });
      await c.ready;
      window.clearTimeout(giveUp);
      const late = performance.now() - started > LOAD_LIMIT;
      if (mist && !skipped && !late && !revealed) {
        c.intro(scene, 0);
        const m = mist.mountMistIntro({
          renderer: c.renderer, scene: c.scene, camera: c.camera, container: stage, colors: OPAL, duration: ENTRY_MS, veil,
          onProgress: (p) => { c.intro(scene, p); if (p > 0.62) finishEntry(); },
          onDone: () => { c.intro(scene, 1); finishEntry(); },
        });
        intro = m;
        await m.ready;
        root.classList.add('cite-3d');
        c.start();
        await m.done;
        intro = null;
      } else {
        if (!revealed) { veil?.classList.add('is-gone'); finishEntry(); }
        c.start();
        requestAnimationFrame(() => root.classList.add('cite-3d'));
      }
      c.setPaused(dialogs.some((d) => d.open));
    })
    .catch((err) => { console.error(err); failed(); });
}
