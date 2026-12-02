// The configurator (/commander), step by step. The page works without this script (all steps visible);
// with it, one step shows at a time, each step is checked with the same rules as the server
// (validateOrder from src/lib/order.ts), and the summary, the mini preview and the phone bar follow every answer.
import { PLANS, THEMES, HEROES, SHAPES, MOODS, SUBSCRIPTION, euro, deposit, balance, isPlan, type PlanId } from '../lib/pricing.ts';
import { validateOrder, defaultLayout, inspectLogo, checkLogo, normalizeHex, ALWAYS_PAGES, ORDER_STEPS, type OrderError } from '../lib/order.ts';

const NB = ' ';
const DRAFT_KEY = 'ocs-commande';
const LANG_SHORT: Record<string, string> = { Français: 'FR', Nederlands: 'NL', English: 'EN', Español: 'ES', Português: 'PT', Italiano: 'IT' };
const CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const PLAN_ORDER = Object.keys(PLANS) as PlanId[];
type Look = (typeof THEMES)[number]['look'];

const form = document.getElementById('order') as HTMLFormElement | null;
if (form) init(form);

function init(form: HTMLFormElement) {
  form.noValidate = true;
  const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = form) => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
  const steps = $$<HTMLFieldSetElement>('fieldset[data-step]', form);
  const total = steps.length;
  const items = $$<HTMLElement>('[data-step-item]', form);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const wide = window.matchMedia('(min-width: 1024px)');
  const live = $('#cfg-live');

  let current = 1;
  let reached = 1;
  const passed = new Set<number>();
  let heroTouched = false;
  let logoUrl = '';
  let logoCheck: Promise<string | null> | null = null; // resolves to an error message, or null
  let logoError: string | null = null;

  const announce = (text: string) => {
    if (!live) return;
    live.textContent = '';
    window.setTimeout(() => { live.textContent = text; }, 40);
  };

  // ---------- reading the form ----------
  const radio = (name: string) => $<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? '';
  const checked = (name: string) => $$<HTMLInputElement>(`input[name="${name}"]:checked`, form).map((i) => i.value);
  const input = (name: string) => $<HTMLInputElement>(`[name="${name}"]`);
  const planId = (): PlanId => { const p = radio('plan'); return isPlan(p) ? p : 'opale'; };
  const themeInput = () => $<HTMLInputElement>('input[name="theme"]:checked');
  const lookOf = (el: HTMLInputElement | null): Look => {
    try { return JSON.parse(el?.dataset.look || ''); } catch { return THEMES[0].look; }
  };
  const custom = () => radio('palette') === 'custom';

  /** The answers as the server will read them (the colours only count with "Mes couleurs"). */
  function answers() {
    const fd = new FormData(form);
    if (!custom()) { fd.delete('accent'); fd.delete('accent2'); }
    return fd;
  }

  // ---------- errors ----------
  const errorBox = (field: string) => $(`[data-error-for="${field}"]`);
  const controlsOf = (field: string) => {
    // the typed code first: that is where a wrong value comes from, so it gets the focus
    if (field === 'accent' || field === 'accent2') return $$<HTMLElement>(`[data-hex-for="${field}"], #${field}`, form);
    return $$<HTMLElement>(`[name="${field}"]`, form);
  };
  function showError(field: string, message: string | null) {
    const box = errorBox(field);
    if (box) {
      box.hidden = !message;
      const span = box.querySelector('span');
      if (span) span.textContent = message ?? '';
    }
    controlsOf(field).forEach((c) => (message ? c.setAttribute('aria-invalid', 'true') : c.removeAttribute('aria-invalid')));
  }
  const fieldsOf = (n: number) => $$<HTMLElement>('[data-error-for]', steps[n - 1]).map((e) => e.dataset.errorFor || '');

  /** The problems of one step: the shared rules, plus what only the browser can see (hex typing, logo bytes). */
  async function problems(n: number): Promise<OrderError[]> {
    if (n === 5 && logoCheck) logoError = await logoCheck;
    const r = validateOrder(answers());
    const list = 'errors' in r ? r.errors.filter((e) => e.step === n) : [];
    if (n === 5) {
      if (custom()) {
        for (const [field, label] of [['accent', 'Couleur principale'], ['accent2', 'Couleur d\'accent']] as const) {
          const hex = $<HTMLInputElement>(`[data-hex-for="${field}"]`);
          if (hex && !hex.hidden && normalizeHex(hex.value) === undefined && !list.some((e) => e.field === field)) {
            list.push({ field, step: 5, message: `${label}${NB}: utilisez le format #rrggbb.` });
          }
        }
      }
      if (logoError && !list.some((e) => e.field === 'logo')) list.push({ field: 'logo', step: 5, message: logoError });
    }
    return list;
  }

  /** Checks a step. With `show`, the messages appear and the first wrong answer gets the focus. */
  async function check(n: number, show: boolean) {
    const list = await problems(n);
    if (show) {
      const wrong = new Map(list.map((e) => [e.field, e.message]));
      for (const field of fieldsOf(n)) showError(field, wrong.get(field) ?? null);
      if (list.length) {
        const first = controlsOf(list[0].field).find((c) => !(c as HTMLInputElement).disabled && !c.hidden);
        first?.focus({ preventScroll: false });
        announce(list.length === 1 ? list[0].message : `${list.length} réponses à corriger. ${list[0].message}`);
      }
    }
    if (list.length) passed.delete(n);
    else passed.add(n);
    return list.length === 0;
  }

  // once a message shows, it updates while the client corrects the answer
  form.addEventListener('input', (e) => refreshError(e.target));
  form.addEventListener('change', (e) => refreshError(e.target));
  function refreshError(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return;
    const field = (target as HTMLInputElement).name || target.dataset.hexFor || '';
    const box = field ? errorBox(field) : null;
    if (!box || box.hidden) return;
    const step = Number(target.closest<HTMLElement>('[data-step]')?.dataset.step || 0);
    if (!step) return;
    problems(step).then((list) => showError(field, list.find((e) => e.field === field)?.message ?? null));
  }

  // ---------- steps ----------
  function renderStepper() {
    items.forEach((li, i) => {
      const n = i + 1;
      const link = li.querySelector<HTMLAnchorElement>('[data-goto]');
      const dot = li.querySelector<HTMLElement>('.step-dot');
      const done = passed.has(n) && n !== current;
      li.classList.toggle('is-done', done);
      if (n === current) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
      if (dot) dot.innerHTML = done ? CHECK_SVG : '';
      if (link) {
        const open = n <= reached;
        link.setAttribute('aria-disabled', String(!open));
        if (open) link.removeAttribute('tabindex');
        else link.tabIndex = -1;
        const state = n === current ? ', étape en cours' : done ? ', terminée' : open ? '' : ', pas encore disponible';
        link.setAttribute('aria-label', `Étape ${n}${NB}: ${ORDER_STEPS[n - 1]}${state}`);
      }
    });
    const meter = $('[data-meter]');
    meter?.style.setProperty('--p', String(current / total));
  }

  function show(n: number, opts: { focus?: boolean } = {}) {
    const dir = n >= current ? 1 : -1;
    const changed = n !== current;
    current = n;
    reached = Math.max(reached, n);
    steps.forEach((s, i) => {
      const on = i + 1 === n;
      s.classList.toggle('is-current', on);
      s.classList.remove('cfg-in-fwd', 'cfg-in-back');
    });
    const step = steps[n - 1];
    if (changed && !reduce.matches) {
      void step.offsetWidth; // restart the entrance
      step.classList.add(dir > 0 ? 'cfg-in-fwd' : 'cfg-in-back');
    }
    renderStepper();
    if (opts.focus !== false) {
      const nav = $('.cfg-stepper');
      const top = (nav ?? step).getBoundingClientRect().top;
      const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) * 16 || 64;
      if (top < header || top > window.innerHeight * 0.5) {
        window.scrollTo({ top: window.scrollY + top - header - 16, behavior: reduce.matches ? 'auto' : 'smooth' });
      }
      step.querySelector<HTMLElement>('[data-step-title]')?.focus({ preventScroll: true });
    }
  }

  async function next() {
    if (!(await check(current, true))) return;
    if (current < total) show(current + 1);
  }

  /** Goes to a step already reached; going forward checks every step on the way. */
  async function goTo(n: number) {
    if (n === current || n > reached) return;
    if (n < current) return show(n);
    for (let k = current; k < n; k++) {
      if (!(await check(k, false))) {
        if (k !== current) show(k, { focus: false });
        await check(k, true);
        return;
      }
    }
    show(n);
  }

  form.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('[data-next]')) { e.preventDefault(); next(); return; }
    if (t.closest('[data-prev]')) { e.preventDefault(); if (current > 1) show(current - 1); return; }
    const link = t.closest<HTMLElement>('[data-goto]');
    if (link) { e.preventDefault(); goTo(Number(link.dataset.goto)); return; }
    const up = t.closest<HTMLElement>('[data-set-plan]');
    if (up && up.dataset.setPlan) { e.preventDefault(); setPlan(up.dataset.setPlan); }
  });

  // Enter in a text field moves on instead of sending the whole order early
  form.addEventListener('submit', async (e) => {
    if (form.dataset.sending === '1') return;
    e.preventDefault();
    if (current < total) { next(); return; }
    for (let k = 1; k <= total; k++) {
      if (!(await check(k, false))) {
        if (k !== current) show(k, { focus: false });
        await check(k, true);
        return;
      }
    }
    saveDraft();
    form.dataset.sending = '1';
    const btn = $<HTMLButtonElement>('[data-submit]');
    if (btn) btn.setAttribute('aria-busy', 'true');
    const label = $('[data-submit-label]');
    if (label) label.textContent = 'Envoi en cours…';
    HTMLFormElement.prototype.submit.call(form);
  });
  // back from the next page (bfcache): the button works again
  window.addEventListener('pageshow', () => {
    delete form.dataset.sending;
    $('[data-submit]')?.removeAttribute('aria-busy');
    const label = $('[data-submit-label]');
    if (label) label.textContent = 'Recevoir mon aperçu gratuit';
  });

  // ---------- level, pages, structure ----------
  function setPlan(id: string) {
    const r = $<HTMLInputElement>(`input[name="plan"][value="${id}"]`);
    if (!r) return;
    r.checked = true;
    update({ planChanged: true });
    announce(`Niveau ${PLANS[id as PlanId].name} choisi.`);
  }

  function applyPages(planChanged: boolean) {
    const plan = planId();
    const max = PLANS[plan].maxPages;
    const boxes = $$<HTMLInputElement>('input[name="pages"]', form);
    const removed: string[] = [];
    for (const b of boxes) {
      if (b.dataset.shop && plan !== 'diamant') {
        if (b.checked) removed.push(b.value);
        b.checked = false;
      }
    }
    let count = ALWAYS_PAGES.length;
    for (const b of boxes) {
      if (!b.checked) continue;
      if (count >= max) { b.checked = false; removed.push(b.value); continue; }
      count++;
    }
    for (const b of boxes) b.disabled = (!!b.dataset.shop && plan !== 'diamant') || (!b.checked && count >= max);

    $$('[data-pages-count]', form).forEach((e) => (e.textContent = String(count)));
    $$('[data-pages-max]', form).forEach((e) => (e.textContent = String(max)));
    $$('[data-plan-name]', form).forEach((e) => (e.textContent = PLANS[plan].name));
    const bar = $('[data-pages-bar]');
    if (bar) bar.style.width = `${Math.round((count / max) * 100)}%`;

    // a note when the limit is reached, with the next level as a way out
    const note = $('[data-cap-note]');
    const text = $('[data-cap-text]');
    const upgrade = $<HTMLButtonElement>('[data-cap-upgrade]');
    const bigger = PLAN_ORDER[PLAN_ORDER.indexOf(plan) + 1];
    const atCap = count >= max && boxes.some((b) => !b.checked && !b.dataset.shop);
    if (note && text && upgrade) {
      if (removed.length && planChanged) {
        text.textContent = `${removed.length === 1 ? `La page ${removed[0]} a été retirée` : `${removed.length} pages ont été retirées`} pour rester dans le niveau ${PLANS[plan].name}.`;
      } else if (atCap) {
        text.textContent = `Le niveau ${PLANS[plan].name} comprend ${max} pages, Accueil et Contact compris.`;
      }
      note.hidden = !(atCap || (removed.length && planChanged));
      if (bigger && !note.hidden) {
        upgrade.hidden = false;
        upgrade.dataset.setPlan = bigger;
        upgrade.textContent = `Passer à ${PLANS[bigger].name} (${PLANS[bigger].maxPages} pages)`;
      } else upgrade.hidden = true;
    }
    if (removed.length && planChanged) announce(`${removed.join(', ')} retirée${removed.length > 1 ? 's' : ''} pour rester dans le niveau ${PLANS[plan].name}.`);
    return count;
  }

  function applyStructure() {
    const quartz = planId() === 'quartz';
    const theme = radio('theme');
    const d = defaultLayout(theme);
    const note = $('[data-quartz-note]');
    if (note) note.hidden = !quartz;
    for (const name of ['hero', 'shape', 'mood'] as const) {
      const radios = $$<HTMLInputElement>(`input[name="${name}"]`, form);
      // Quartz shows the theme's structure; the hero follows the theme until the client picks one
      const follow = quartz || (name === 'hero' && !heroTouched) || !radios.some((r) => r.checked);
      for (const r of radios) {
        if (follow) r.checked = r.value === d[name];
        r.disabled = quartz;
      }
    }
  }

  // ---------- colours and logo ----------
  function applyThemeColours() {
    const look = lookOf(themeInput());
    const sw = $$<HTMLElement>('[data-theme-swatches] i', form);
    [look.bg2, look.accent, look.accent2, look.ink].forEach((c, i) => { if (sw[i]) sw[i].style.background = c; });
    if (!custom()) {
      for (const field of ['accent', 'accent2'] as const) {
        const picker = $<HTMLInputElement>(`#${field}`);
        const hex = $<HTMLInputElement>(`[data-hex-for="${field}"]`);
        if (picker) picker.value = look[field];
        if (hex) hex.value = look[field];
      }
    }
    for (const field of ['accent', 'accent2'] as const) {
      const v = $<HTMLInputElement>(`#${field}`)?.value;
      const s = $(`[data-swatch="${field}"]`);
      if (s && v) s.style.background = v;
    }
  }

  function chooseCustom() {
    const r = $<HTMLInputElement>('input[name="palette"][value="custom"]');
    if (r && !r.checked) { r.checked = true; announce('Mes couleurs sélectionnées.'); }
  }

  $$<HTMLInputElement>('[data-hex-for]', form).forEach((hex) => {
    hex.hidden = false;
    hex.addEventListener('input', () => {
      const v = normalizeHex(hex.value);
      const picker = $<HTMLInputElement>(`#${hex.dataset.hexFor}`);
      chooseCustom();
      if (v && picker) { picker.value = v; update(); }
    });
    hex.addEventListener('blur', () => {
      const v = normalizeHex(hex.value);
      if (v) hex.value = v;
    });
  });
  $$<HTMLInputElement>('.cfg-picker', form).forEach((picker) => {
    picker.addEventListener('input', () => {
      const hex = $<HTMLInputElement>(`[data-hex-for="${picker.id}"]`);
      if (hex) hex.value = picker.value;
      chooseCustom();
      update();
    });
  });

  const logo = $<HTMLInputElement>('#logo');
  const fmtSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))}${NB}Ko` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')}${NB}Mo`);
  function clearLogo(silent = false) {
    if (logo) logo.value = '';
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    logoUrl = '';
    logoCheck = null;
    logoError = null;
    const card = $('[data-logo-card]');
    if (card) card.hidden = true;
    showError('logo', null);
    if (!silent) { announce('Logo retiré.'); logo?.focus(); }
    update();
  }
  logo?.addEventListener('change', () => {
    const file = logo.files?.[0];
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    logoUrl = '';
    logoError = null;
    if (!file) { clearLogo(true); return; }
    const declared = checkLogo(file);
    logoCheck = declared.ok ? inspectLogo(file).then((r) => (r.ok ? null : 'error' in r ? r.error : null)) : Promise.resolve('error' in declared ? declared.error : null);
    logoCheck.then((err) => {
      if (logo.files?.[0] !== file) return; // another file was picked meanwhile
      showError('logo', err);
      const card = $('[data-logo-card]');
      if (err) {
        // the refused file is not sent: the order goes on without a logo unless another one is chosen
        logo.value = '';
        logoCheck = null;
        logoError = null;
        if (card) card.hidden = true;
        announce(err);
        update();
        return;
      }
      // shown as an image only (never inserted as markup), from the client's own file
      logoUrl = URL.createObjectURL(file);
      const img = $<HTMLImageElement>('[data-logo-img]');
      if (img) img.src = logoUrl;
      const name = $('[data-logo-name]');
      if (name) name.textContent = file.name;
      const size = $('[data-logo-size]');
      if (size) size.textContent = fmtSize(file.size);
      if (card) card.hidden = false;
      const again = $('[data-logo-again]');
      if (again) again.hidden = true;
      announce(`Logo ${file.name} ajouté.`);
      update();
    });
  });
  $('[data-logo-clear]')?.addEventListener('click', () => clearLogo());
  // the input covers the drop zone, so the browser handles the drop itself; we only show the hover state
  const drop = $('[data-drop]');
  if (drop) {
    let depth = 0;
    drop.addEventListener('dragenter', () => { depth++; drop.classList.add('is-over'); });
    drop.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) drop.classList.remove('is-over'); });
    drop.addEventListener('drop', () => { depth = 0; drop.classList.remove('is-over'); });
  }

  // ---------- Tranquillité: the option of step 1 and the switch of the summary are the same answer ----------
  const sub = $<HTMLInputElement>('input[data-sub]');
  const mirror = $<HTMLInputElement>('input[data-sub-mirror]');
  mirror?.addEventListener('change', () => {
    if (sub) sub.checked = mirror.checked;
    update();
    announce(mirror.checked ? `${SUBSCRIPTION.name} ajoutée à votre commande.` : `${SUBSCRIPTION.name} retirée.`);
  });

  // ---------- summary and mini preview ----------
  const setAll = (sel: string, text: string) => $$(sel, document).forEach((e) => (e.textContent = text));
  const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);

  function update(opts: { planChanged?: boolean } = {}) {
    const plan = planId();
    const p = PLANS[plan];
    const pages = applyPages(!!opts.planChanged);
    applyStructure();
    applyThemeColours();

    const site = p.site;
    setAll('[data-sum-plan]', p.name);
    setAll('[data-sum-total]', euro(site));
    setAll('[data-sum-deposit]', euro(deposit(site)));
    setAll('[data-sum-balance]', euro(balance(site)));
    setAll('[data-sum-split]', `${euro(deposit(site))} à l'aperçu validé, ${euro(balance(site))} à la livraison`);
    const tInput = themeInput();
    setAll('[data-sum-theme]', tInput?.dataset.name || '');
    setAll('[data-sum-pages]', `${pages} page${pages > 1 ? 's' : ''}`);
    const langs = checked('languages').map((l) => LANG_SHORT[l] || l);
    setAll('[data-sum-langs]', langs.length ? langs.join(', ') : 'aucune langue');

    const withSub = !!sub?.checked;
    if (mirror) mirror.checked = withSub;
    const monthly = `${euro(SUBSCRIPTION.monthly)}${NB}/${NB}mois`;
    setAll('[data-sum-subline]', withSub ? `Avec ${SUBSCRIPTION.name}, ${monthly} dès la mise en ligne, sans engagement` : `Sans l'option ${SUBSCRIPTION.name}`);
    // kept short: the bar is one line on a 375 px phone
    setAll('[data-sum-barline]', withSub ? `+ ${SUBSCRIPTION.name}, ${monthly}` : 'Rien à payer aujourd\'hui');

    // the mini preview follows the theme, the structure and the colours
    const mini = $('[data-mini]', document);
    if (mini) {
      const look = lookOf(tInput);
      const a1 = custom() ? normalizeHex($<HTMLInputElement>('#accent')?.value) || look.accent : look.accent;
      const a2 = custom() ? normalizeHex($<HTMLInputElement>('#accent2')?.value) || look.accent2 : look.accent2;
      mini.dataset.theme = radio('theme') || THEMES[0].id;
      mini.dataset.hero = radio('hero') || 'split';
      mini.dataset.shape = radio('shape') || 'soft';
      mini.dataset.mood = radio('mood') || 'calme';
      mini.style.setProperty('--m-bg', look.bg);
      mini.style.setProperty('--m-bg2', look.bg2);
      mini.style.setProperty('--m-ink', look.ink);
      mini.style.setProperty('--m-accent', a1);
      mini.style.setProperty('--m-accent2', a2);
      const title = $('[data-mini-title]', mini);
      if (title) title.textContent = tInput?.dataset.sample || '';
      const company = (input('company')?.value || '').trim();
      const nm = $('[data-mini-name]', mini);
      if (nm) nm.textContent = company || 'Votre entreprise';
      const domain = (input('domain')?.value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#\s].*$/, '');
      const url = $('[data-mini-url]', mini);
      if (url) url.textContent = domain || (company && slug(company) ? `${slug(company)}.be` : 'votre-site.be');
      const img = $<HTMLImageElement>('[data-mini-logo]', mini);
      if (img) {
        if (logoUrl) { img.src = logoUrl; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
      }
      const hero = HEROES.find((h) => h.id === mini.dataset.hero)?.name.toLowerCase();
      const shape = SHAPES.find((s) => s.id === mini.dataset.shape)?.name.toLowerCase();
      const mood = MOODS.find((m) => m.id === mini.dataset.mood)?.name.toLowerCase();
      setAll('[data-mini-caption]', `${tInput?.dataset.name || ''}, héros ${hero}, angles ${shape}, ambiance ${mood}`);
    }
  }

  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'hero') heroTouched = true;
    if (t.name === 'palette' && t.value === 'theme') {
      // back to the theme's own colours
      ['accent', 'accent2'].forEach((f) => showError(f, null));
    }
    update({ planChanged: t.name === 'plan' });
  });
  form.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'company' || t.name === 'domain') update();
  });

  // ---------- phone: bottom bar and summary sheet ----------
  const sheet = document.getElementById('cfg-sheet') as HTMLDialogElement | null;
  const summary = document.getElementById('cfg-summary');
  const aside = document.querySelector('.cfg-aside');
  const sheetBody = sheet?.querySelector('[data-sheet-body]');
  const opener = $<HTMLButtonElement>('[data-sheet-open]');
  opener?.addEventListener('click', () => {
    if (!sheet || !summary || !sheetBody || typeof sheet.showModal !== 'function') return;
    sheetBody.append(summary);
    sheet.showModal();
    opener.setAttribute('aria-expanded', 'true');
  });
  sheet?.addEventListener('close', () => {
    if (summary && aside) aside.append(summary);
    opener?.setAttribute('aria-expanded', 'false');
    opener?.focus({ preventScroll: true });
  });
  wide.addEventListener('change', () => { if (wide.matches && sheet?.open) sheet.close(); });

  // ---------- keeping the answers when the server sends the client back ----------
  function saveDraft() {
    const data: [string, string][] = [];
    new FormData(form).forEach((v, k) => {
      if (k === 'website') return;
      if (typeof v === 'string') data.push([k, v]);
      else if (k === 'logo' && v.size > 0) data.push(['__logo', v.name]);
    });
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(data)); } catch { /* private mode: nothing kept */ }
  }
  function restoreDraft(): boolean {
    let data: unknown;
    try { data = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); } catch { return false; }
    if (!Array.isArray(data) || !data.length) return false;
    const pairs = data.filter((x): x is [string, string] => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string');
    const names = new Set(pairs.map(([k]) => k));
    for (const el of $$<HTMLInputElement>('input[type="checkbox"][name]', form)) el.checked = false;
    for (const [k, v] of pairs) {
      if (k === '__logo') {
        // a browser never refills a file field: a reminder, not an error (the logo stays optional)
        const again = $('[data-logo-again]');
        const s = again?.querySelector('span');
        if (again && s) { s.textContent = `Le logo n'a pas été gardé. Choisissez à nouveau le fichier ${v.slice(-80)}.`; again.hidden = false; }
        continue;
      }
      const els = $$<HTMLInputElement>(`[name="${CSS.escape(k)}"]`, form);
      for (const el of els) {
        if (el.type === 'checkbox' || el.type === 'radio') { if (el.value === v) el.checked = true; }
        else if (el.type !== 'file') el.value = v;
      }
    }
    for (const field of ['accent', 'accent2']) {
      const v = (form.elements.namedItem(field) as HTMLInputElement | null)?.value;
      const hex = $<HTMLInputElement>(`[data-hex-for="${field}"]`);
      if (hex && v) hex.value = v;
    }
    if (names.has('hero')) heroTouched = true;
    return true;
  }

  // ---------- start ----------
  const params = new URLSearchParams(location.search);
  let start = Number(form.dataset.start) || 1;
  if (params.get('erreur') && restoreDraft()) {
    reached = total;
    const r = validateOrder(answers());
    for (let k = 1; k <= total; k++) if (!('errors' in r) || !r.errors.some((e) => e.step === k)) passed.add(k);
  } else {
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* nothing kept */ }
    start = 1;
  }
  if (sub && mirror) mirror.checked = sub.checked;
  update();
  show(start, { focus: false });
  if (params.get('erreur') && start > 1) check(start, true);
}
