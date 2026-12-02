// Opal mist intro: pearly veils that part, coloured light shafts, halos and pollen, then nothing.
// The studio home attaches it to its city scene; Diamant client sites give it a hero and it draws
// on its own transparent canvas. three is imported on demand, only on the WebGL path.
// Reduced motion, lite mode or no WebGL 2: no 3D, a 300 ms CSS fade, then done.

// three has no type declarations in this repo (no @types/three): its objects are typed loosely.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export interface MistIntroOptions {
  /** Element the mist covers (hero, home stage). Hosts the overlay canvas when no scene is given. */ container: HTMLElement;
  /** 2 to 5 hex colours (#rgb or #rrggbb) tinting the light, halos and pollen. */ colors: string[];
  /** Total length in ms, from dense mist to nothing (1200 to 10000). Default 3500. */ duration?: number;
  /** Light mode: no WebGL, a 300 ms CSS fade. prefers-reduced-motion forces it. */ lite?: boolean;
  /** Existing three renderer, scene and PerspectiveCamera: the host keeps rendering every frame. */
  renderer?: Any; scene?: Any; camera?: Any;
  /** Element covering the container at first paint (background: mistVeilCss), faded once the mist is drawn. */
  veil?: HTMLElement | null;
  /** First wheel, touch, click or key press clears the mist. Default: true on its own canvas, false attached. */
  skipOnInput?: boolean;
  /** Linear progress 0 → 1, every frame (camera move, interface timing). */ onProgress?: (p: number) => void;
  onDone?: () => void;
}

export interface MistIntroHandle {
  skip(): void; // clears what is left in 450 ms
  dispose(): void; // stops now and frees everything, GPU included
  ready: Promise<void>; // the mist is on stage: await it before the host's first render (resolves at once without WebGL)
  done: Promise<void>; // the mist is gone and its resources are freed
}

type RGB = [number, number, number];

const OPAL = ['#c9b8f2', '#f3b9d8', '#a9ddf0', '#b5ebcf', '#f4df92'];
const PEARL: RGB = [0.969, 0.973, 0.965]; // #f7f8f6
const SHADE: RGB = [0.835, 0.839, 0.89]; // #d5d6e3, the thick part of a veil
const WHITE: RGB = [1, 1, 1];
const PEARL_TOP = '#fbfbf9', MIST = '#eef3f1';
const CSS_FADE = 300, SKIP_MS = 450, EASE_CSS = 'cubic-bezier(.23,1,.32,1)';

// motion: the studio's ease-out, cubic-bezier(.23, 1, .32, 1), solved for x with Newton steps
const EASE = (x: number) => {
  if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
  const f = (t: number, a: number, b: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const s = 3 * (1 - 3 * 0.32 + 3 * 0.23) * t * t + 2 * (3 * 0.32 - 6 * 0.23) * t + 3 * 0.23;
    t = Math.min(1, Math.max(0, t - (f(t, 0.23, 0.32) - x) / s));
  }
  return f(t, 1, 1);
};
const FADE = (x: number) => 1 - (1 - x) * (1 - x); // opacity: a gentler ease-out, so the mist lingers
const span = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function hexRgb(hex: string): RGB {
  let h = hex.trim().slice(1);
  if (h.length === 3) h = h.replace(/./g, '$&$&');
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function palette(colors: string[]): RGB[] {
  const ok = (Array.isArray(colors) ? colors : []).filter((c) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(c).trim()));
  return (ok.length >= 2 ? ok.slice(0, 5) : OPAL).map(hexRgb);
}

// light version of a colour, hue kept: pastels gain depth (so they show on pearl), dark colours are lifted
function glow(c: RGB): RGB {
  const target = 0.68, lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  if (lum <= target) return mix(c, WHITE, (target - lum) / (1 - lum));
  const k = Math.min(2.2, (1 - target) / Math.max(1 - lum, 1e-3));
  return c.map((v) => Math.max(0, 1 - (1 - v) * k)) as RGB;
}

const rgba = (c: RGB, a: number) => `rgba(${c.map((v) => Math.round(v * 255)).join(',')},${a})`;

/** CSS background matching the dense first frame: give it to a server-rendered veil, pass that as `veil`. */
export function mistVeilCss(colors: string[]): string {
  const g = palette(colors).map(glow);
  return [
    `radial-gradient(58% 46% at 76% 10%,${rgba(g[0], 0.5)},transparent 70%)`,
    `radial-gradient(50% 42% at 16% 44%,${rgba(g[1 % g.length], 0.34)},transparent 72%)`,
    `radial-gradient(70% 46% at 52% 104%,${rgba(g[2 % g.length], 0.3)},transparent 72%)`,
    `linear-gradient(180deg,${PEARL_TOP},${MIST})`,
  ].join(',');
}

const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// one veil of mist: domain-warped value noise in an elliptical falloff, density in the alpha channel
function veilTexture(T: Any, seed: number) {
  const rnd = mulberry(seed), lat = new Float32Array(64 * 64).map(() => rnd());
  const at = (x: number, y: number) => lat[(y & 63) * 64 + (x & 63)];
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
  };
  const fbm = (x: number, y: number, octaves: number) => {
    let f = 0, amp = 0.5, norm = 0;
    for (let o = 0; o < octaves; o++) { f += amp * noise(x, y); norm += amp; x = x * 2.02 + 5.3; y = y * 2.02 + 1.7; amp *= 0.5; }
    return f / norm;
  };
  const w = 256, h = 128, canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d')!, img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = x / w, ny = y / h, warp = fbm(nx * 2.4, ny * 1.6 + 7, 3) * 1.8;
    const f = fbm(nx * 4 + warp, ny * 2.6 - warp * 0.5, 4);
    const ex = nx * 2 - 1, ey = ny * 2 - 1, edge = Math.max(0, 1 - ex * ex - ey * ey), i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.min(1, Math.max(0, (f - 0.34) * 3)) * Math.pow(edge, 1.2) * 255;
  }
  ctx.putImageData(img, 0, 0);
  return Object.assign(new T.CanvasTexture(canvas), { generateMipmaps: false, minFilter: T.LinearFilter });
}

// Shaders. Colours are linear, converted for the output, then premultiplied. A factor above 1 makes the
// light glow additively over darker scenes while still tinting the bright mist, where pure additive light vanishes.
const OUT = (k: string) => `gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb *= a * ${k};`;
const VERT = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG_FOG = `uniform vec3 uTop, uBottom, uC0, uC1, uC2; uniform float uOpacity, uTime; varying vec2 vUv;
float blob(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return exp(-dot(d, d) * 2.0); }
void main() {
  vec2 p = (vUv - 0.5) * 1.2 + 0.5;
  float s = sin(uTime * 0.25) * 0.025, a = uOpacity;
  vec3 col = mix(uBottom, uTop, smoothstep(0.0, 1.0, p.y));
  col = mix(col, uC0, 0.5 * blob(p, vec2(0.76 + s, 0.9), vec2(0.58, 0.46)));
  col = mix(col, uC1, 0.34 * blob(p, vec2(0.16, 0.56 - s), vec2(0.5, 0.42)));
  col = mix(col, uC2, 0.3 * blob(p, vec2(0.52, -0.04), vec2(0.7, 0.46)));
  ${OUT('1.0')}
}`;
const FRAG_VEIL = `uniform sampler2D uMap; uniform vec3 uColor, uShade; uniform float uOpacity; varying vec2 vUv;
void main() {
  float d = texture2D(uMap, vUv).a, a = d * uOpacity;
  vec3 col = mix(uColor, uShade, smoothstep(0.2, 1.0, d) * 0.8);
  ${OUT('1.0')}
}`;
const FRAG_AURA = `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
void main() {
  float r = length(vUv - 0.5) * 2.0, a = exp(-r * r * 3.2) * (1.0 - smoothstep(0.82, 1.0, r)) * uOpacity;
  vec3 col = mix(uColor, vec3(1.0), exp(-r * r * 14.0) * 0.55);
  ${OUT('1.25')}
}`;
// light shaft: a plane hanging from its source, tapered into a cone; the cross profile is computed per pixel
const VERT_RAY = `varying vec2 vLocal;
void main() {
  vec3 p = position; float s = -p.y;
  p.x *= mix(0.28, 1.0, s); vLocal = vec2(p.x, s);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAG_RAY = `uniform vec3 uColor; uniform float uOpacity, uTime, uSeed; varying vec2 vLocal;
void main() {
  float s = vLocal.y, u = vLocal.x / (0.5 * mix(0.28, 1.0, s));
  float across = pow(max(0.0, 1.0 - u * u), 1.6), along = smoothstep(0.0, 0.14, s) * (1.0 - smoothstep(0.25, 1.0, s));
  float breakup = 0.72 + 0.28 * sin(s * 11.0 + uSeed * 3.0 - uTime * 0.9) * sin(u * 3.0 + uSeed + uTime * 0.4);
  float a = across * along * breakup * uOpacity;
  vec3 col = mix(uColor, vec3(1.0), across * 0.45);
  ${OUT('1.15')}
}`;
// pollen: position = (x, y in -1..1 of the view, depth); drift and spread run on the GPU
const VERT_POLLEN = `attribute vec3 aData; attribute vec3 aTint;
uniform float uTime, uSpread, uTanHalf, uAspect, uScale, uOpacity; varying vec3 vTint; varying float vAlpha;
void main() {
  float t = uTime * aData.z, d = position.z * (1.0 - 0.3 * uSpread);
  vec2 n = position.xy * (1.0 + 0.3 * uSpread)
    + vec2(sin(t * 0.7 + aData.y * 6.283) * 0.035, cos(t * 0.5 + aData.y * 4.0) * 0.03 + uTime * 0.01 * aData.z);
  vec4 mv = modelViewMatrix * vec4(n.x * d * uTanHalf * uAspect, n.y * d * uTanHalf, -d, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aData.x * uScale / -mv.z, 1.0, 64.0);
  vTint = aTint;
  vAlpha = uOpacity * (0.6 + 0.4 * sin(uTime * 1.6 * aData.z + aData.y * 6.283));
}`;
const FRAG_POLLEN = `varying vec3 vTint; varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, d = 1.0 - smoothstep(0.0, 1.0, r), a = d * d * vAlpha;
  vec3 col = mix(vTint, vec3(1.0), (1.0 - smoothstep(0.0, 0.45, r)) * 0.5);
  ${OUT('1.2')}
}`;

// three r163+ needs WebGL 2
const webgl2 = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

// full-cover layer with inline styles only (fine under a strict CSP); stacking through --mist-z
function cover(el: HTMLElement, fixed: boolean) {
  el.className = 'mist-intro';
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { position: fixed ? 'fixed' : 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none', zIndex: 'var(--mist-z, 30)' });
}

function fadeOut(el: HTMLElement, ms: number, remove: boolean) {
  el.style.transition = `opacity ${ms}ms ${EASE_CSS}`;
  void el.offsetWidth; // commit the start state so the transition runs
  el.style.opacity = '0';
  setTimeout(() => (remove ? el.remove() : (el.hidden = true)), ms + 30);
}

const safe = (fn?: () => void) => { try { fn?.(); } catch (e) { console.error(e); } };

export function mountMistIntro(opts: MistIntroOptions): MistIntroHandle {
  const { container } = opts;
  const duration = Math.min(10000, Math.max(1200, Number(opts.duration) || 3500));
  const rgb = palette(opts.colors), attached = !!(opts.scene && opts.camera);
  const fixed = container === document.body || container === document.documentElement;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let ended = false, fading = false, veilGone = !opts.veil, overlay: HTMLElement | null = null;
  let resolveReady!: () => void, resolveDone!: () => void;
  const ready = new Promise<void>((r) => (resolveReady = r)), done = new Promise<void>((r) => (resolveDone = r));
  let teardown = () => {};
  let skipNow = () => (opts.veil ? cssFade() : end()); // before the mist is drawn

  let posChanged = false, posBefore = '';
  const ensurePosition = () => {
    if (fixed || posChanged || getComputedStyle(container).position !== 'static') return;
    posBefore = container.style.position;
    posChanged = true;
    container.style.position = 'relative';
  };
  const hideVeil = (ms: number) => {
    if (!veilGone && opts.veil) fadeOut(opts.veil, ms, false);
    veilGone = true;
  };

  // the host's own fog goes dense right away, then eases back to its original values
  const fog = attached ? opts.scene.fog : null;
  const fog0 = fog && { density: fog.density, near: fog.near, far: fog.far, color: fog.color.clone() };
  const fogMist = fog && fog.color.clone().setRGB(PEARL[0], PEARL[1], PEARL[2], 'srgb');
  const setFog = (f: number) => {
    if (!fog || opts.scene.fog !== fog) return;
    if (fog.isFogExp2 && fog0.density > 0) fog.density = fog0.density * (1 + 4 * f);
    else if (fog.isFog) fog.far = fog0.near + (fog0.far - fog0.near) * (1 - 0.8 * f);
    fog.color.copy(fog0.color).lerp(fogMist, 0.65 * f);
  };

  const INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const onInput = () => handle.skip();
  const listenInput = opts.skipOnInput ?? !attached;
  if (listenInput) INPUT.forEach((e) => addEventListener(e, onInput, { passive: true }));

  function end() {
    if (ended) return;
    ended = true;
    if (listenInput) INPUT.forEach((e) => removeEventListener(e, onInput));
    safe(teardown);
    setFog(0);
    overlay?.remove();
    hideVeil(CSS_FADE);
    if (posChanged) container.style.position = posBefore;
    safe(() => opts.onProgress?.(1));
    resolveReady();
    resolveDone();
    safe(opts.onDone);
  }

  function cssFade() {
    if (ended || fading) return;
    fading = true;
    safe(teardown);
    teardown = () => {};
    if (opts.veil) hideVeil(CSS_FADE);
    else {
      overlay = document.createElement('div');
      cover(overlay, fixed);
      Object.assign(overlay.style, { background: mistVeilCss(opts.colors), opacity: '0.9' });
      ensurePosition();
      container.appendChild(overlay);
      fadeOut(overlay, CSS_FADE, true);
    }
    resolveReady();
    setTimeout(end, CSS_FADE + 60);
  }

  function start(T: Any) {
    const own = !attached, mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 768;
    const rand = mulberry(7), mats: Any[] = [], geos: Any[] = [], texes: Any[] = [];
    let renderer: Any = attached ? opts.renderer : null, scene: Any = opts.scene, camera: Any = opts.camera;
    let canvas: HTMLCanvasElement | null = null, group: Any = null, raf = 0, ro: ResizeObserver | null = null;
    let prevHook: Any = null, hadHook = false;

    // set first, so a failure halfway still frees what was made
    teardown = () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      removeEventListener('resize', resize);
      ro?.disconnect();
      if (attached && scene.onBeforeRender === hook) {
        if (hadHook) scene.onBeforeRender = prevHook;
        else delete scene.onBeforeRender;
      }
      group?.removeFromParent();
      [...mats, ...geos, ...texes].forEach((r) => r.dispose());
      if (canvas) {
        canvas.removeEventListener('webglcontextlost', end);
        renderer?.dispose();
        renderer?.forceContextLoss(); // frees GPU memory now, not at garbage collection
        canvas.remove();
      }
    };

    if (own) {
      canvas = document.createElement('canvas');
      cover(canvas, fixed);
      if (!opts.veil) canvas.style.opacity = '0';
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
      renderer.setClearColor(0x000000, 0);
      scene = new T.Scene();
      camera = new T.PerspectiveCamera(50, 1, 0.1, 40);
    }

    // distances follow the camera's near plane, so any scene unit works
    const unit = Math.min(Math.max(camera.near, 1e-3) * 10, camera.far / 10);
    const quad = new T.PlaneGeometry(1, 1), beam = new T.PlaneGeometry(1, 1).translate(0, -0.5, 0);
    geos.push(quad, beam);
    const col = (c: RGB) => new T.Color().setRGB(c[0], c[1], c[2], T.SRGBColorSpace);
    const at = <X>(list: X[], i: number) => list[i % list.length];
    const light = rgb.map(glow), u = (value: unknown) => ({ value });
    const mat = (frag: string, uniforms: Record<string, Any>, vert = VERT) => {
      const m = new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, side: T.DoubleSide });
      mats.push(m);
      return m;
    };
    // after the host's transparent objects; inside: fog, veils (sorted back to front), halos, shafts, pollen
    group = new T.Group();
    group.renderOrder = 1000;
    const add = (geo: Any, m: Any, layer: number, Kind: Any = T.Mesh) => {
      const o = Object.assign(new Kind(geo, m), { frustumCulled: false, renderOrder: layer });
      group.add(o);
      return o;
    };

    const fogMat = mat(FRAG_FOG, {
      uTop: u(col(hexRgb(PEARL_TOP))), uBottom: u(col(hexRgb(MIST))), uC0: u(col(light[0])), uC1: u(col(at(light, 1))), uC2: u(col(at(light, 2))), uOpacity: u(0.97), uTime: u(0),
    });
    const fogMesh = add(quad, fogMat, -1);

    texes.push(...[11, 29, 47].map((s) => veilTexture(T, s)));
    const nVeil = mobile ? 7 : 10;
    const veils = Array.from({ length: nVeil }, (_, i) => {
      const n = 1 - i / (nVeil - 1), side = i % 2 ? 1 : -1, c = at(rgb, i); // far first: sane order even unsorted
      const m = mat(FRAG_VEIL, { uMap: u(texes[i % 3]), uColor: u(col(mix(PEARL, c, 0.1))), uShade: u(col(mix(SHADE, c, 0.22))), uOpacity: u(0) });
      return {
        mesh: add(quad, m, 0), m, side, d0: unit * (0.9 + 6.4 * Math.pow(n, 1.15)), base: 0.6 + 0.3 * n, start: 0.04 + 0.3 * n,
        x0: side * (0.04 + 0.26 * rand()), y0: -0.28 + 0.5 * rand(), reach: 0.75 + 0.5 * rand(), size: 1.15 + 0.6 * rand(),
        stretch: 0.9 + 0.4 * rand(), rot: (rand() - 0.5) * 0.5, spin: (rand() - 0.5) * 0.03, phase: rand() * 6.28,
      };
    });
    const auras = Array.from({ length: Math.min(4, Math.max(3, rgb.length)) }, (_, i) => {
      const m = mat(FRAG_AURA, { uColor: u(col(at(light, i))), uOpacity: u(0) }), src = i === 0; // the big one marks the light source
      return {
        mesh: add(quad, m, 1), m, d: unit * (src ? 6 : 3 + 2.5 * rand()), x: src ? 0.3 : (rand() - 0.5) * 0.7, y: src ? 0.36 : -0.1 + 0.38 * rand(),
        s: src ? 1.25 : 0.5 + 0.3 * rand(), peak: src ? 0.6 : 0.3 + 0.14 * rand(), phase: rand() * 6.28,
      };
    });
    // a fan of shafts from one source above the top right corner, each with its own tint, width and depth
    const nRay = mobile ? 5 : 8;
    const rays = Array.from({ length: nRay }, (_, i) => {
      const m = mat(FRAG_RAY, { uColor: u(col(mix(at(light, i), WHITE, 0.25))), uOpacity: u(0), uTime: u(0), uSeed: u(rand() * 10) }, VERT_RAY);
      return {
        mesh: add(beam, m, 2), m, d: unit * (2 + 4.5 * rand()), a: -0.95 + (0.85 * (i + 0.2 + 0.6 * rand())) / nRay,
        w: 0.06 + 0.15 * rand(), peak: 0.3 + 0.3 * rand(), phase: rand() * 6.28,
      };
    });

    const count = mobile ? 120 : 260, pos = new Float32Array(count * 3), data = new Float32Array(count * 3), tint = new Float32Array(count * 3);
    for (let k = 0; k < count; k++) {
      const c = col(at(light, k));
      pos.set([rand() * 2.1 - 1.05, rand() * 2.1 - 1.05, unit * (0.8 + 6.4 * rand())], k * 3);
      data.set([unit * (0.006 + 0.016 * rand()), rand(), 0.5 + rand()], k * 3);
      tint.set([c.r, c.g, c.b], k * 3);
    }
    const pollen = new T.BufferGeometry();
    pollen.setAttribute('position', new T.BufferAttribute(pos, 3));
    pollen.setAttribute('aData', new T.BufferAttribute(data, 3));
    pollen.setAttribute('aTint', new T.BufferAttribute(tint, 3));
    geos.push(pollen);
    const pu = { uTime: u(0), uSpread: u(0), uTanHalf: u(1), uAspect: u(1), uScale: u(1), uOpacity: u(0) };
    add(pollen, mat(FRAG_POLLEN, pu, VERT_POLLEN), 3, T.Points);

    let time = 0;
    const update = (p: number) => {
      const tanH = Math.tan((camera.fov * Math.PI) / 360) / (camera.zoom || 1), aspect = camera.aspect || 1;
      const viewH = (d: number) => 2 * d * tanH;
      const fogA = 1 - FADE(span(p, 0.1, 0.9)), glowI = EASE(span(p, 0.02, 0.32)) * (1 - FADE(span(p, 0.45, 1)));
      const fh = viewH(unit * 8) * 1.2;
      fogMesh.position.set(0, 0, -unit * 8);
      fogMesh.scale.set(fh * aspect, fh, 1);
      fogMat.uniforms.uOpacity.value = 0.97 * fogA;
      fogMat.uniforms.uTime.value = time;
      setFog(fogA);
      for (const v of veils) {
        const q = span(p, v.start, v.start + 0.66), m = EASE(q);
        const H = viewH(v.d0), W = H * aspect, size = v.size * Math.max(W, H * 1.25);
        const d = v.d0 - (v.d0 - unit * 0.5) * 0.45 * m; // the viewer moves through the veil as it parts
        v.mesh.position.set((v.x0 + v.side * v.reach * m) * W + Math.sin(time * 0.15 + v.phase) * 0.03 * W, (v.y0 + 0.05 * m) * H, -d);
        v.mesh.scale.set(size, size * 0.5 * v.stretch, 1);
        v.mesh.rotation.z = v.rot + time * v.spin;
        v.m.uniforms.uOpacity.value = v.base * (1 - FADE(span(q, 0.15, 1)));
      }
      for (const a of auras) {
        const H = viewH(a.d), W = H * aspect, s = a.s * Math.max(W, H) * (1 + 0.05 * Math.sin(time * 0.6 + a.phase));
        a.mesh.position.set(a.x * W, a.y * H, -a.d);
        a.mesh.scale.set(s, s, 1);
        a.m.uniforms.uOpacity.value = glowI * a.peak;
      }
      for (const r of rays) {
        const H = viewH(r.d), W = H * aspect;
        r.mesh.position.set(0.3 * W, 0.62 * H, -r.d);
        r.mesh.rotation.z = r.a + 0.03 * Math.sin(time * 0.35 + r.phase);
        r.mesh.scale.set(r.w * H * (aspect < 1 ? 1.15 : 1), 1.9 * H, 1);
        r.m.uniforms.uOpacity.value = glowI * r.peak * (0.8 + 0.2 * Math.sin(time * 0.9 + r.phase));
        r.m.uniforms.uTime.value = time;
      }
      pu.uTime.value = time;
      pu.uSpread.value = EASE(span(p, 0.08, 1));
      pu.uTanHalf.value = tanH;
      pu.uAspect.value = aspect;
      pu.uScale.value = ((renderer?.domElement?.height || innerHeight * (devicePixelRatio || 1)) * 0.5) / tanH;
      pu.uOpacity.value = 0.9 * EASE(span(p, 0, 0.2)) * (1 - FADE(span(p, 0.55, 1)));
    };

    // the mist lives in camera space: it follows the host camera, exactly at render time through the hook
    const scl = new T.Vector3();
    function follow() {
      if (!attached) return;
      camera.updateMatrixWorld();
      camera.matrixWorld.decompose(group.position, group.quaternion, scl);
      group.updateMatrixWorld(true);
    }
    function hook(this: Any, ...args: Any[]) {
      if (args[2] === camera) follow();
      return prevHook.apply(this, args);
    }
    function resize() {
      if (!canvas) return;
      const w = fixed ? innerWidth : container.clientWidth || innerWidth, h = fixed ? innerHeight : container.clientHeight || innerHeight;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.75));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    let last = 0, elapsed = 0, first = true, skipAt = -1, skipFrom = 0;
    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      elapsed += last ? Math.min(now - last, 50) : 16; // a long stall never jumps ahead
      time = elapsed / 1000;
      last = now;
      let p = Math.min(1, elapsed / duration);
      if (skipAt >= 0) p = skipFrom + (1 - skipFrom) * EASE(Math.min(1, (elapsed - skipAt) / SKIP_MS));
      update(p);
      follow();
      if (own) renderer.render(scene, camera);
      if (first) {
        first = false;
        hideVeil(400);
        const c = canvas;
        if (c && c.style.opacity === '0') {
          c.style.transition = `opacity ${CSS_FADE}ms ${EASE_CSS}`;
          requestAnimationFrame(() => (c.style.opacity = '1'));
        }
      }
      safe(() => opts.onProgress?.(p));
      if (p >= 1) end();
    }
    function onVisibility() {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else if (!raf && !ended) { last = 0; raf = requestAnimationFrame(tick); }
    }

    if (attached) {
      hadHook = Object.prototype.hasOwnProperty.call(scene, 'onBeforeRender');
      prevHook = scene.onBeforeRender;
      scene.onBeforeRender = hook;
    }
    scene.add(group);
    if (canvas) {
      canvas.addEventListener('webglcontextlost', end);
      ensurePosition();
      container.appendChild(canvas);
      if ('ResizeObserver' in window) (ro = new ResizeObserver(resize)).observe(container);
      addEventListener('resize', resize);
      resize();
    }
    document.addEventListener('visibilitychange', onVisibility);
    follow();
    update(0);
    skipNow = () => {
      if (skipAt < 0) { skipAt = elapsed; skipFrom = Math.min(1, elapsed / duration); }
    };
    resolveReady();
    if (!document.hidden) raf = requestAnimationFrame(tick);
  }

  const handle: MistIntroHandle = { skip: () => { if (!ended && !fading) skipNow(); }, dispose: () => end(), ready, done };

  if (reduce || opts.lite || (!attached && !webgl2())) cssFade();
  else {
    setFog(1);
    import('three')
      .then((T) => {
        if (ended || fading) return;
        try { start(T); } catch (e) { console.error(e); cssFade(); }
      })
      .catch(() => cssFade());
  }
  return handle;
}
