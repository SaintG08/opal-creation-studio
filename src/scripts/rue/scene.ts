// La rue : une rue commerçante de Bruxelles, la nuit, après la pluie. Scène three.js temps réel.
// Maisons étroites à pignons à gradins, vitrines au rez-de-chaussée, néons aux couleurs de l'opale,
// pavés mouillés qui reflètent tout (monde miroir sous un sol semi-transparent).
// Aucune image générée : briques, pavés, néons et ciel sont dessinés en canvas ; les seules photos
// sont celles des démos, dans les vitrines.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BoxGeometry, PlaneGeometry, CylinderGeometry, SphereGeometry,
  ExtrudeGeometry, MeshLambertMaterial, Shape, MeshStandardMaterial, MeshBasicMaterial, CanvasTexture, TextureLoader, Texture, RepeatWrapping,
  SRGBColorSpace, ACESFilmicToneMapping, Color, FogExp2, HemisphereLight, DirectionalLight, PointLight, AdditiveBlending,
  DoubleSide, InstancedMesh, Object3D, Vector2, Vector3, BackSide, Material,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BufferGeometry } from 'three';

export type TradeId = 'cafe' | 'coiffure' | 'artisan';

// Néons dans les couleurs de la marque (les cinq pastels de l'opale), poussés pour la nuit.
export const NEON = { lilac: '#c9a8ff', pink: '#ff8fc8', sky: '#7fd8ff', mint: '#7ff0c0', honey: '#ffd27a', white: '#fff4e6' };

type Shop = {
  x: number; w: number; h: number; brick: string; gable: 'step' | 'flat' | 'point';
  sign?: string; neon?: string; interior?: 'photo' | 'warm' | 'cool' | 'dark' | 'shutter';
  photo?: string; blade?: boolean; key?: 'visitor' | 'cafe' | 'coiffure' | 'artisan';
  /** photo floue pour l'intérieur d'une boutique ordinaire */
  soft?: string;
};

// La rue, d'ouest en est. Les x sont les centres des maisons (mètres). La façade est en z = 0.
export const SHOPS: Shop[] = [
  { x: -21, w: 6.5, h: 13, brick: '#5a3328', gable: 'flat', sign: 'Tabac', soft: '/img/demos/cafe/cafes-sm.webp', neon: NEON.honey, interior: 'warm' },
  { x: -14.5, w: 6, h: 14.5, brick: '#6b3a2c', gable: 'step', sign: 'Pharmacie', soft: '/img/demos/coiffure/bac-sm.webp', neon: NEON.mint, interior: 'cool', blade: true },
  { x: -8, w: 6.5, h: 12.5, brick: '#4d3a33', gable: 'point', sign: 'Boulangerie', neon: NEON.honey, interior: 'shutter' },
  { x: -1.5, w: 6.5, h: 15, brick: '#713d2b', gable: 'step', sign: 'Fleurs', soft: '/img/demos/coiffure/boucles-sm.webp', neon: NEON.pink, interior: 'warm', blade: true },
  { x: 5, w: 6, h: 13.5, brick: '#55332d', gable: 'flat', sign: 'Librairie', soft: '/img/demos/artisan/escalier-sm.webp', neon: NEON.lilac, interior: 'warm' },
  { x: 11.5, w: 6.5, h: 16, brick: '#68402f', gable: 'step', sign: 'Le Cinéma', soft: '/img/demos/artisan/cuisine-bois-sm.webp', neon: NEON.sky, interior: 'cool', blade: true },
  { x: 18, w: 5.5, h: 12, brick: '#4a3530', gable: 'point', interior: 'dark' },
  { x: 25, w: 7, h: 15.5, brick: '#7a432f', gable: 'step', interior: 'dark', blade: true, key: 'visitor' },
  { x: 32, w: 6, h: 13, brick: '#5e372b', gable: 'flat', sign: 'Tailleur', soft: '/img/demos/coiffure/brushing-sm.webp', neon: NEON.white, interior: 'warm' },
  { x: 38.5, w: 6.5, h: 14.5, brick: '#6d3b2a', gable: 'step', sign: 'Maison Lumen', neon: NEON.honey, interior: 'photo', photo: '/img/demos/cafe/salle.webp', blade: true, key: 'cafe' },
  { x: 45.5, w: 7, h: 16, brick: '#58362f', gable: 'point', sign: 'Atelier Nacre', neon: NEON.pink, interior: 'photo', photo: '/img/demos/coiffure/salon.webp', blade: true, key: 'coiffure' },
  { x: 52.5, w: 6.5, h: 13.5, brick: '#6a4331', gable: 'step', sign: 'Chêne Clair', neon: NEON.mint, interior: 'photo', photo: '/img/demos/artisan/atelier.webp', blade: true, key: 'artisan' },
  { x: 59, w: 6, h: 12.5, brick: '#503229', gable: 'flat', sign: 'Épicerie', soft: '/img/demos/cafe/toast-sm.webp', neon: NEON.sky, interior: 'warm' },
  { x: 66, w: 7.5, h: 11, brick: '#3f3431', gable: 'flat', interior: 'shutter' },
  { x: 73.5, w: 7.5, h: 11.5, brick: '#463733', gable: 'flat', interior: 'shutter' },
  { x: 81, w: 7, h: 14, brick: '#5c382c', gable: 'step', sign: 'Galerie', soft: '/img/demos/artisan/cage-escalier-sm.webp', neon: NEON.lilac, interior: 'cool' },
  { x: 88, w: 6.5, h: 13, brick: '#6b3d2e', gable: 'point', sign: 'Opticien', soft: '/img/demos/coiffure/fer-sm.webp', neon: NEON.sky, interior: 'cool', blade: true },
  { x: 94.5, w: 6.5, h: 15, brick: '#5a3429', gable: 'step', sign: 'Chocolatier', soft: '/img/demos/cafe/latte-sm.webp', neon: NEON.honey, interior: 'warm', blade: true },
  { x: 101, w: 6, h: 12.5, brick: '#4e3a33', gable: 'flat', sign: 'Frites', soft: '/img/demos/cafe/oeufs-sm.webp', neon: NEON.honey, interior: 'warm', blade: true },
  { x: 107.5, w: 7, h: 14, brick: '#6f412f', gable: 'step', sign: 'Café', soft: '/img/demos/cafe/benedict-sm.webp', neon: NEON.pink, interior: 'warm' },
  { x: 114.5, w: 7, h: 13, brick: '#55352c', gable: 'point', interior: 'dark' },
];

export const VISITOR = SHOPS.find((s) => s.key === 'visitor')!;
/** Vitrine du visiteur, en coordonnées monde : centre et taille (pour projeter la maquette HTML dessus). */
export const VISITOR_WINDOW = { x: VISITOR.x - 0.75, y: 1.78, z: -0.04, w: 4.4, h: 2.56 };
/** Lampadaires des étapes, d'ouest en est. */
export const STEP_LAMPS = [84.5, 91.25, 97.75, 104.25];

// ── Petites aides ────────────────────────────────────────────
function rand(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; }
function tex(c: HTMLCanvasElement, repeat = false) {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function brickTexture() {
  const [c, g] = canvas(512, 512);
  const r = rand(7);
  g.fillStyle = '#8a8580'; g.fillRect(0, 0, 512, 512); // joints
  const bh = 32, bw = 96;
  for (let row = 0; row < 512 / bh; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < 512 + bw; x += bw) {
      const v = 0.78 + r() * 0.3;
      g.fillStyle = `rgb(${Math.round(255 * v)},${Math.round(236 * v)},${Math.round(226 * v)})`;
      g.fillRect(x + off + 3, row * bh + 3, bw - 6, bh - 6);
      g.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
      g.fillRect(x + off + 3, row * bh + bh - 9, bw - 6, 6);
    }
  }
  return tex(c, true);
}

function cobbleTexture() {
  const [c, g] = canvas(512, 512);
  const r = rand(11);
  g.fillStyle = '#15161b'; g.fillRect(0, 0, 512, 512);
  const s = 32;
  for (let y = 0; y < 512; y += s) for (let x = (y / s) % 2 ? -s / 2 : 0; x < 512; x += s) {
    const v = 40 + r() * 34;
    g.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
    g.beginPath(); g.roundRect(x + 2, y + 2, s - 4, s - 4, 6); g.fill();
  }
  return tex(c, true);
}

/** Alpha du sol mouillé : un grain fin et régulier, le reflet traverse partout un peu (pas de taches). */
function puddleTexture() {
  const [c, g] = canvas(512, 512);
  const r = rand(23);
  const img = g.createImageData(512, 512);
  for (let i = 0; i < img.data.length; i += 4) { const v = 214 + Math.floor(r() * 34); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  return tex(c, true);
}

function skyTexture() {
  const [c, g] = canvas(16, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#05060d'); gr.addColorStop(0.45, '#0c1030'); gr.addColorStop(0.62, '#2a1f4a'); gr.addColorStop(0.72, '#4a2d4f'); gr.addColorStop(1, '#0a0b14');
  g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
  return tex(c);
}

function glowTexture(color: string) {
  const [c, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, color); gr.addColorStop(0.35, color + '88'); gr.addColorStop(1, color + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(c);
}

function interiorTexture(kind: 'warm' | 'cool' | 'dark', seed: number) {
  const [c, g] = canvas(256, 160);
  const r = rand(seed);
  const base = kind === 'warm' ? ['#ffc27a', '#a8552c'] : kind === 'cool' ? ['#e8f6ff', '#5a7d96'] : ['#0b0c12', '#050509'];
  const gr = g.createRadialGradient(128, 40, 10, 128, 80, 200);
  gr.addColorStop(0, base[0]); gr.addColorStop(1, base[1]);
  g.fillStyle = gr; g.fillRect(0, 0, 256, 160);
  if (kind !== 'dark') {
    // étagères, comptoir et silhouettes : juste assez pour qu'on lise « un intérieur »
    g.fillStyle = 'rgba(40,20,10,.55)';
    for (let i = 0; i < 3; i++) g.fillRect(14, 40 + i * 30, 228, 5);
    g.fillStyle = 'rgba(30,15,8,.75)'; g.fillRect(0, 118, 256, 42);
    for (let i = 0; i < 2; i++) { const x = 40 + r() * 170; g.fillStyle = 'rgba(25,12,6,.7)'; g.beginPath(); g.ellipse(x, 96, 11, 13, 0, 0, Math.PI * 2); g.fill(); g.fillRect(x - 13, 106, 26, 30); }
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,240,210,.9)'; g.beginPath(); g.arc(30 + i * 65, 12, 4, 0, Math.PI * 2); g.fill(); }
  }
  return tex(c);
}

/** Intérieur photographique flou (bokeh) : une vraie photo, floutée et teintée, lue comme « une boutique éclairée ». */
function blurredPhoto(url: string, tint: string, onReady: () => void) {
  const [c, g] = canvas(256, 160);
  g.fillStyle = tint; g.fillRect(0, 0, 256, 160);
  const t = tex(c);
  const img = new Image();
  img.onload = () => {
    g.filter = 'blur(5px) saturate(1.15) brightness(1.08)';
    const r = Math.max(256 / img.width, 160 / img.height);
    g.drawImage(img, (256 - img.width * r) / 2, (160 - img.height * r) / 2, img.width * r, img.height * r);
    g.filter = 'none';
    g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, 256, 160);
    g.globalCompositeOperation = 'source-over';
    t.needsUpdate = true; onReady();
  };
  img.src = url;
  return t;
}

function shutterTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#3a3d44'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) { g.fillStyle = '#2a2c31'; g.fillRect(0, y + 6, 128, 2); g.fillStyle = '#4a4e56'; g.fillRect(0, y, 128, 1); }
  return tex(c, true);
}

/** Enseigne au néon. `lit` = nombre de lettres allumées (le reste reste en tube éteint). */
export function drawNeon(g: CanvasRenderingContext2D, W: number, H: number, text: string, color: string, lit: number, flicker = 1) {
  g.clearRect(0, 0, W, H);
  const chars = [...text];
  let size = H * 0.56;
  g.font = `500 ${size}px Geist, "Geist Variable", system-ui, sans-serif`;
  while (g.measureText(text).width > W * 0.88 && size > 12) { size -= 2; g.font = `500 ${size}px Geist, "Geist Variable", system-ui, sans-serif`; }
  const total = g.measureText(text).width;
  let x = (W - total) / 2;
  const y = H / 2 + size * 0.35;
  g.lineJoin = 'round';
  chars.forEach((ch, i) => {
    const on = i < lit;
    const cw = g.measureText(ch).width;
    if (on) {
      g.save();
      g.globalAlpha = flicker;
      g.shadowColor = color;
      for (const blur of [H * 0.32, H * 0.14, H * 0.05]) { g.shadowBlur = blur; g.fillStyle = color; g.fillText(ch, x, y); }
      g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = 0.85 * flicker; g.fillText(ch, x, y);
      g.restore();
    } else {
      g.fillStyle = 'rgba(120,120,130,.35)'; g.fillText(ch, x, y);
    }
    x += cw;
  });
}

function neonSign(text: string, color: string, w: number, h: number) {
  const [c, g] = canvas(1024, Math.round((1024 * h) / w));
  drawNeon(g, c.width, c.height, text, color, [...text].length);
  const t = tex(c);
  const m = new MeshBasicMaterial({ map: t, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, side: DoubleSide });
  return { mesh: new Mesh(new PlaneGeometry(w, h), m), canvas: c, ctx: g, texture: t };
}

/** Fusionne les maillages statiques d'un groupe par matériau : des centaines d'objets deviennent une poignée de dessins. */
function mergeStatic(root: Group, mats: Set<Material>) {
  root.updateMatrixWorld(true);
  const buckets = new Map<Material, BufferGeometry[]>();
  const done: Mesh[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || (m as InstancedMesh).isInstancedMesh || !mats.has(m.material as Material)) return;
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    g.clearGroups();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    (buckets.get(m.material as Material) || buckets.set(m.material as Material, []).get(m.material as Material)!).push(g);
    done.push(m);
  });
  done.forEach((m) => m.parent?.remove(m));
  for (const [mat, geos] of buckets) { const merged = mergeGeometries(geos); if (merged) root.add(new Mesh(merged, mat)); }
}

// ── La scène ─────────────────────────────────────────────────
export type Street = ReturnType<typeof createStreet>;

export function createStreet(cnv: HTMLCanvasElement, opts: { mobile: boolean; reduce: boolean }) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas: cnv, antialias: !opts.mobile, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts.mobile ? 1.4 : 1.05;
  const dpr = Math.min(devicePixelRatio || 1, opts.mobile ? 1.5 : 1.75);
  renderer.setPixelRatio(dpr);

  const scene = new Scene();
  scene.background = new Color('#07080f');
  scene.fog = new FogExp2('#0a0b16', opts.mobile ? 0.022 : 0.016);
  const camera = new PerspectiveCamera(42, 1, 0.1, 400);

  scene.add(new HemisphereLight('#3a4f8f', '#120b10', opts.mobile ? 1.15 : 0.55));
  const moon = new DirectionalLight('#8aa2ff', 0.35); moon.position.set(-30, 40, 30); scene.add(moon);

  // ── matériaux partagés
  const brickMap = brickTexture();
  const brickMats = new Map<string, MeshLambertMaterial>();
  const brick = (c: string) => {
    if (!brickMats.has(c)) brickMats.set(c, new MeshLambertMaterial({ map: brickMap, color: new Color(c).multiplyScalar(1.6) }));
    return brickMats.get(c)!;
  };
  const stone = new MeshLambertMaterial({ color: '#3b4049' });
  const lightStone = new MeshLambertMaterial({ color: '#8d8a84' });
  const frameMat = new MeshLambertMaterial({ color: '#16181d' });
  const glassStreaks = (() => {
    const [c, g] = canvas(256, 160);
    g.clearRect(0, 0, 256, 160);
    for (const [x, w, a] of [[30, 26, 0.22], [70, 8, 0.14], [150, 40, 0.12], [210, 10, 0.18]] as const) {
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, 'rgba(190,210,255,0)'); gr.addColorStop(0.5, `rgba(190,210,255,${a})`); gr.addColorStop(1, 'rgba(190,210,255,0)');
      g.save(); g.translate(0, 0); g.transform(1, 0, -0.45, 1, 40, 0); g.fillStyle = gr; g.fillRect(x, 0, w, 160); g.restore();
    }
    return tex(c);
  })();
  const glassMat = new MeshBasicMaterial({ map: glassStreaks, transparent: true, opacity: 0.45, depthWrite: false, blending: AdditiveBlending });
  const curtain = (() => {
    const [c, g] = canvas(64, 96);
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, '#5a2e1c'); gr.addColorStop(0.22, '#ffcf96'); gr.addColorStop(0.5, '#ffe6bd'); gr.addColorStop(0.78, '#ffcf96'); gr.addColorStop(1, '#5a2e1c');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 96);
    const v = g.createLinearGradient(0, 0, 0, 96); v.addColorStop(0, 'rgba(40,20,10,.45)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(40,20,10,.35)');
    g.fillStyle = v; g.fillRect(0, 0, 64, 96);
    return tex(c);
  })();
  const litWin = new MeshBasicMaterial({ map: curtain, color: new Color('#ffffff').multiplyScalar(0.62) });
  const litWin2 = new MeshBasicMaterial({ map: curtain, color: new Color('#b8c8ff').multiplyScalar(0.38) });
  const darkWin = new MeshLambertMaterial({ color: '#0c1020' });
  const shutterMat = new MeshLambertMaterial({ map: shutterTexture() });
  const loader = new TextureLoader();

  // ── le monde (façades, vitrines, enseignes) : il est aussi dessiné en miroir sous le sol mouillé
  const world = new Group();
  scene.add(world);
  const signs: { name: string; ctx: CanvasRenderingContext2D; canvas: HTMLCanvasElement; texture: Texture; color: string }[] = [];
  const winGeo = new PlaneGeometry(1.1, 1.7);
  const winPositions: { lit: Vector3[]; lit2: Vector3[]; dark: Vector3[] } = { lit: [], lit2: [], dark: [] };
  const r = rand(42);

  let visitorInterior!: Mesh;
  let visitorFlat!: ReturnType<typeof neonSign>;
  let visitorBlade!: ReturnType<typeof neonSign>;
  let visitorOpen!: ReturnType<typeof neonSign>;

  for (const s of SHOPS) {
    const b = new Group();
    b.position.x = s.x;
    world.add(b);
    const half = s.w / 2;
    // façade des étages (au-dessus de la vitrine), avec son pignon
    // contour : du bandeau (4,3 m) jusqu'au toit, côté gauche, puis symétrique
    const left: Vector2[] = [new Vector2(-half, 4.3), new Vector2(-half, s.h)];
    if (s.gable === 'step') {
      // pignon à gradins : 5 marches qui montent vers le centre
      const steps = 5, rise = 3.4 / steps, run = (half * 0.82) / steps;
      let x = -half, y = s.h;
      for (let i = 0; i < steps; i++) { y += rise; left.push(new Vector2(x, y)); x += run; left.push(new Vector2(x, y)); }
    } else if (s.gable === 'point') {
      left.push(new Vector2(0, s.h + 3.4));
    }
    const right = left.slice().reverse().filter((p) => p.x < -0.0001).map((p) => new Vector2(-p.x, p.y));
    const shape = new Shape([...left, ...right]);
    buildSlab(shape);
    if (s.gable === 'flat') {
      const cornice = new Mesh(new BoxGeometry(s.w + 0.3, 0.35, 0.7), lightStone);
      cornice.position.set(0, s.h + 0.1, 0.05); b.add(cornice);
    }
    function buildSlab(sh: Shape) {
      const g = new ExtrudeGeometry(sh, { depth: 0.6, bevelEnabled: false });
      g.translate(0, 0, -0.6);
      const m = new Mesh(g, brick(s.brick));
      b.add(m);
      // le flanc de la maison (profondeur), sombre
      const side = new Mesh(new BoxGeometry(0.1, s.h, 9), stone);
      side.position.set(half - 0.05, s.h / 2, -5); b.add(side);
    }
    // bandeau de pierre et enseigne
    const band = new Mesh(new BoxGeometry(s.w, 0.75, 0.45), stone);
    band.position.set(0, 3.92, 0.05); b.add(band);
    const sill = new Mesh(new BoxGeometry(s.w + 0.2, 0.12, 0.5), lightStone);
    sill.position.set(0, 4.36, 0.05); b.add(sill);
    // piliers de la vitrine
    for (const px of [-half + 0.22, half - 0.22]) {
      const p = new Mesh(new BoxGeometry(0.44, 3.55, 0.45), stone);
      p.position.set(px, 1.77, 0.05); b.add(p);
    }
    // fenêtres des étages (instanciées plus bas)
    const cols = s.w > 6.6 ? 3 : 2;
    for (let y = 5.4; y < s.h - 0.9; y += 2.7) {
      for (let cI = 0; cI < cols; cI++) {
        const x = s.x + (cols === 3 ? (cI - 1) * 2.05 : (cI - 0.5) * 2.4);
        const roll = r();
        const v = new Vector3(x, y, 0.02);
        (roll < 0.28 ? winPositions.lit : roll < 0.42 ? winPositions.lit2 : winPositions.dark).push(v);
      }
    }
    // vitrine : intérieur en retrait, vitre, porte
    const winW = s.w - 2.6, winX = -0.75;
    const back = new Mesh(new BoxGeometry(s.w - 0.9, 3.5, 0.1), frameMat);
    back.position.set(0, 1.77, -1.6); b.add(back);
    let interiorMat: Material;
    if (s.interior === 'photo' && s.photo) {
      const t = loader.load(s.photo); t.colorSpace = SRGBColorSpace;
      interiorMat = new MeshBasicMaterial({ map: t, color: new Color('#ffe0bd').multiplyScalar(0.92) });
    } else if (s.interior === 'shutter') {
      interiorMat = shutterMat;
    } else if (s.soft) {
      const tint = s.interior === 'cool' ? '#cfe4ff' : '#ffc890';
      const mat = new MeshBasicMaterial({ color: new Color('#ffffff').multiplyScalar(0.85) });
      mat.map = blurredPhoto(s.soft, tint, () => { mat.needsUpdate = true; });
      interiorMat = mat;
    } else {
      interiorMat = new MeshBasicMaterial({ map: interiorTexture(s.interior === 'cool' ? 'cool' : s.interior === 'warm' ? 'warm' : 'dark', Math.round(s.x * 7 + 100)) });
    }
    const interior = new Mesh(new PlaneGeometry(winW, 2.56), interiorMat);
    interior.position.set(winX, 1.78, -0.9); b.add(interior);
    if (s.key === 'visitor') visitorInterior = interior;
    const frame = new Mesh(new BoxGeometry(winW + 0.16, 0.12, 0.2), frameMat);
    frame.position.set(winX, 0.44, -0.05); b.add(frame);
    const frameTop = frame.clone(); frameTop.position.y = 3.1; b.add(frameTop);
    const glass = new Mesh(new PlaneGeometry(winW, 2.56), glassMat);
    glass.position.set(winX, 1.78, -0.04); b.add(glass);
    const door = new Mesh(new BoxGeometry(1.15, 2.9, 0.12), frameMat);
    door.position.set(half - 0.95, 1.45, -0.3); b.add(door);
    const doorGlass = new Mesh(new PlaneGeometry(0.8, 1.5), s.interior === 'dark' || s.interior === 'shutter' ? darkWin : interiorMat);
    doorGlass.position.set(half - 0.95, 1.85, -0.22); b.add(doorGlass);
    const plinth = new Mesh(new BoxGeometry(winW + 0.2, 0.44, 0.3), stone);
    plinth.position.set(winX, 0.22, 0); b.add(plinth);
    // lumière de la vitrine qui déborde sur le trottoir
    if (s.interior === 'warm' || s.interior === 'cool' || s.interior === 'photo') {
      const pool = new Mesh(new PlaneGeometry(winW + 2, 3.2), new MeshBasicMaterial({ map: glowTexture(s.interior === 'cool' ? '#bfe6ff' : '#ffb870'), transparent: true, opacity: 0.32, blending: AdditiveBlending, depthWrite: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(winX, 0.16, 1.4); b.add(pool);
    }
    // enseignes
    if (s.sign && s.neon) {
      const n = neonSign(s.sign, s.neon, s.w - 1.6, 0.62);
      n.mesh.position.set(0, 3.94, 0.3); b.add(n.mesh);
      signs.push({ name: s.sign, ctx: n.ctx, canvas: n.canvas, texture: n.texture, color: s.neon });
      if (s.blade) {
        const bl = neonSign(s.sign, s.neon, 1.6, 0.5);
        bl.mesh.rotation.y = Math.PI / 2; bl.mesh.position.set(-half + 0.35, 5.0, 1.0); b.add(bl.mesh);
        const plate = new Mesh(new BoxGeometry(0.06, 0.62, 1.75), frameMat);
        plate.position.set(-half + 0.35, 5.0, 1.0); b.add(plate);
        const arm = new Mesh(new BoxGeometry(0.05, 0.05, 1.9), frameMat); arm.position.set(-half + 0.35, 5.36, 1.0); b.add(arm);
      }
    }
    if (s.key === 'visitor') {
      visitorFlat = neonSign('Votre nom ici', NEON.lilac, s.w - 1.6, 0.62);
      visitorFlat.mesh.position.set(0, 3.94, 0.3); b.add(visitorFlat.mesh);
      visitorBlade = neonSign('Votre nom ici', NEON.lilac, 2.6, 0.78);
      visitorBlade.mesh.rotation.y = Math.PI / 2; visitorBlade.mesh.position.set(-half + 0.35, 5.3, 1.45); b.add(visitorBlade.mesh);
      const plate = new Mesh(new BoxGeometry(0.06, 0.95, 2.75), frameMat); plate.position.set(-half + 0.35, 5.3, 1.45); b.add(plate);
      const arm = new Mesh(new BoxGeometry(0.05, 0.05, 2.9), frameMat); arm.position.set(-half + 0.35, 5.83, 1.45); b.add(arm);
      // la devanture du visiteur est éclairée par l'enseigne : on la lit comme une vraie boutique pendant le pic
      const shopLight = new PointLight('#ffb8d8', 7, 8, 1.6); shopLight.position.set(s.x, 4.4, 2.2); scene.add(shopLight);
      visitorOpen = neonSign('Ouvert', NEON.mint, 0.75, 0.3);
      visitorOpen.mesh.position.set(half - 0.95, 2.25, -0.15); b.add(visitorOpen.mesh);
    }
  }

  // fenêtres des étages, instanciées
  const dummy = new Object3D();
  function instanced(list: Vector3[], mat: Material) {
    if (!list.length) return;
    const im = new InstancedMesh(winGeo, mat, list.length);
    list.forEach((p, i) => { dummy.position.copy(p); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    world.add(im);
    const fr = new InstancedMesh(new BoxGeometry(1.34, 0.16, 0.3), lightStone, list.length * 2);
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 0.93, 0.05); dummy.updateMatrix(); fr.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(p.x, p.y - 0.93, 0.05); dummy.updateMatrix(); fr.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    world.add(fr);
  }
  instanced(winPositions.lit, litWin);
  instanced(winPositions.lit2, litWin2);
  instanced(winPositions.dark, darkWin);

  // trottoir côté façades (dans le monde, donc reflété aussi)
  const sidewalk = new Mesh(new BoxGeometry(170, 0.16, 3), new MeshLambertMaterial({ color: '#4b4d55' }));
  sidewalk.position.set(45, 0.08, 1.5); world.add(sidewalk);
  const curb = new Mesh(new BoxGeometry(170, 0.18, 0.25), lightStone); curb.position.set(45, 0.09, 3.0); world.add(curb);

  // lampadaires bruxellois (fonte, globe) côté façades ; les quatre derniers sont les étapes
  const lampGlobeOn = new MeshBasicMaterial({ color: new Color('#ffd9a0'), toneMapped: false });
  const lampGlobeOff = new MeshLambertMaterial({ color: '#2b2a2c' });
  const lampGlow = glowTexture('#ffb35c');
  const lampsX = [-17, -4, 8.5, 17.6, 35, 49, 62.5, 76, ...STEP_LAMPS, 111];
  const litLamps = new Set([-4, 8.5, 35, 49, 62.5]);
  const stepLamps: { globe: Mesh; halo: Mesh; pool: Mesh; light?: PointLight }[] = [];
  for (const x of lampsX) {
    const step = STEP_LAMPS.includes(x);
    const post = new Mesh(new CylinderGeometry(0.07, 0.12, 4.6, 8), frameMat); post.position.set(x, 2.3, 2.6); world.add(post);
    const base = new Mesh(new CylinderGeometry(0.2, 0.26, 0.6, 8), frameMat); base.position.set(x, 0.3, 2.6); world.add(base);
    const globe = new Mesh(new SphereGeometry(0.28, 16, 12), step ? lampGlobeOff : lampGlobeOn); globe.position.set(x, 4.75, 2.6); world.add(globe);
    const halo = new Mesh(new PlaneGeometry(3.2, 3.2), new MeshBasicMaterial({ map: lampGlow, transparent: true, opacity: step ? 0 : 0.9, blending: AdditiveBlending, depthWrite: false }));
    halo.position.set(x, 4.75, 2.7); world.add(halo);
    const pool = new Mesh(new PlaneGeometry(6, 5), new MeshBasicMaterial({ map: lampGlow, transparent: true, opacity: step ? 0 : 0.28, blending: AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.17, 2.8); world.add(pool);
    let light: PointLight | undefined;
    if (step || (!opts.mobile && litLamps.has(x))) { light = new PointLight('#ffb366', step ? 0 : 9, 13, 1.8); light.position.set(x, 4.5, 3.2); scene.add(light); }
    if (step) stepLamps.push({ globe, halo, pool, light });
  }

  // silhouettes de la ville au loin (visibles depuis la grue de la fin)
  const far = new MeshLambertMaterial({ color: '#0d0f1a' });
  for (let i = 0; i < 40; i++) {
    const w = 6 + r() * 10, h = 14 + r() * 26;
    const m = new Mesh(new BoxGeometry(w, h, 6), far);
    m.position.set(-40 + i * 4.6, h / 2, -18 - r() * 30); world.add(m);
  }

  // fusion de la rangée principale (le miroir clone ensuite des maillages déjà fusionnés)
  mergeStatic(world, new Set<Material>([...brickMats.values(), stone, lightStone, frameMat, shutterMat]));

  // ── la rangée d'en face (côté caméra) : visible dans les plans obliques, sans détail de rez-de-chaussée
  const across = new Group();
  scene.add(across);
  const acrossWins: Vector3[] = [], acrossDark: Vector3[] = [];
  const glowWarm = new MeshBasicMaterial({ color: new Color('#ffb877').multiplyScalar(0.75) });
  const glowCool = new MeshBasicMaterial({ color: new Color('#bcdcff').multiplyScalar(0.55) });
  for (let x = -60, i = 0; x < 140; i++) {
    const w = 5.8 + r() * 1.6, h = 11 + r() * 5.5, cx = x + w / 2;
    const slab = new Mesh(new BoxGeometry(w - 0.06, h, 0.6), brick(SHOPS[i % SHOPS.length].brick)); slab.position.set(cx, h / 2, 23.3); across.add(slab);
    const band = new Mesh(new BoxGeometry(w, 0.7, 0.4), stone); band.position.set(cx, 3.9, 22.9); across.add(band);
    if (r() < 0.7) { const shop = new Mesh(new PlaneGeometry(w - 1.6, 2.4), r() < 0.7 ? glowWarm : glowCool); shop.rotation.y = Math.PI; shop.position.set(cx, 1.75, 22.95); across.add(shop); }
    for (let y = 5.3; y < h - 0.9; y += 2.7) for (const dx of [-1.2, 1.2]) (r() < 0.32 ? acrossWins : acrossDark).push(new Vector3(cx + dx, y, 22.97));
    x += w;
  }
  for (const [list, mat] of [[acrossWins, litWin], [acrossDark, darkWin]] as const) {
    const im = new InstancedMesh(winGeo, mat, list.length);
    list.forEach((p, i) => { dummy.position.copy(p); dummy.rotation.set(0, Math.PI, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    dummy.rotation.set(0, 0, 0);
    across.add(im);
  }
  const farWalk = new Mesh(new BoxGeometry(200, 0.16, 3), new MeshLambertMaterial({ color: '#3d3f47' })); farWalk.position.set(45, 0.08, 21.5); across.add(farWalk);
  mergeStatic(across, new Set<Material>([...brickMats.values(), stone]));

  // ── le monde miroir sous les pavés mouillés
  const mirror = world.clone();
  mirror.scale.y = -1;
  scene.add(mirror);
  // le miroir de l'enseigne du visiteur doit suivre son texte : les clones partagent déjà matériau et texture.

  // chaussée (pavés) et trottoir d'en face, semi-transparents : le reflet apparaît dans les flaques
  const cob = cobbleTexture(); cob.repeat.set(70, 8);
  const pud = puddleTexture(); pud.repeat.set(12, 2);
  const road = new Mesh(new PlaneGeometry(200, 40), new MeshStandardMaterial({ map: cob, alphaMap: pud, transparent: true, opacity: 0.96, roughness: 0.35, metalness: 0.3, color: '#9aa0b4' }));
  cob.repeat.set(78, 20); pud.repeat.set(13, 5);
  road.rotation.x = -Math.PI / 2; road.position.set(45, 0.001, 23); scene.add(road);
  const sideTop = new Mesh(new PlaneGeometry(180, 3), new MeshStandardMaterial({ color: '#40434c', transparent: true, opacity: 0.9, roughness: 0.4, metalness: 0.2, alphaMap: pud }));
  sideTop.rotation.x = -Math.PI / 2; sideTop.position.set(45, 0.17, 1.5); scene.add(sideTop);

  // avant-plan côté caméra : potelets bruxellois et quelques réverbères éteints, ils passent devant (profondeur)
  const bronze = new MeshLambertMaterial({ color: '#2a2422' });
  for (let x = -30; x < 125; x += 3.4) {
    const p = new Mesh(new CylinderGeometry(0.06, 0.08, 0.95, 10), bronze); p.position.set(x, 0.48, 15.2); scene.add(p);
    const cap = new Mesh(new SphereGeometry(0.08, 10, 8), bronze); cap.position.set(x, 0.98, 15.2); scene.add(cap);
  }
  for (const x of [-12, 14, 41, 69, 95]) {
    const post = new Mesh(new CylinderGeometry(0.09, 0.14, 5.4, 8), frameMat); post.position.set(x, 2.7, 16.2); scene.add(post);
  }

  // ciel
  const sky = new Mesh(new SphereGeometry(220, 24, 16), new MeshBasicMaterial({ map: skyTexture(), side: BackSide, fog: false }));
  sky.position.set(45, 0, 0); scene.add(sky);

  // ── rendu (bloom sur ordinateur seulement)
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (!opts.mobile) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new Vector2(512, 512), 0.85, 0.55, 0.62);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // ── état piloté par la page
  let visitorName = 'Votre nom ici';
  let visitorLit = 0;
  let visitorShown = 0; // lettres effectivement allumées (animées)
  let stepLit = [0, 0, 0, 0];
  let openOn = 0;
  let interiorOn = 0;
  const interiorTextures: Partial<Record<TradeId, Texture>> = {};
  const interiorPhotos: Record<TradeId, string> = { cafe: '/img/demos/cafe/comptoir.webp', coiffure: '/img/demos/coiffure/bac.webp', artisan: '/img/demos/artisan/cuisine-claire.webp' };
  const visitorMat = new MeshBasicMaterial({ color: '#0b0c10' });
  visitorInterior.material = visitorMat;
  let trade: TradeId = 'cafe';

  function redrawVisitor() {
    const placeholder = visitorName === 'Votre nom ici';
    for (const sgn of [visitorFlat, visitorBlade]) {
      drawNeon(sgn.ctx, sgn.canvas.width, sgn.canvas.height, visitorName, placeholder ? NEON.lilac : NEON.pink, placeholder ? 0 : visitorShown);
      sgn.texture.needsUpdate = true;
    }
  }
  redrawVisitor();
  drawNeon(visitorOpen.ctx, visitorOpen.canvas.width, visitorOpen.canvas.height, 'Ouvert', NEON.mint, 0);
  visitorOpen.texture.needsUpdate = true;

  function setName(name: string) {
    const n = name.trim().slice(0, 28) || 'Votre nom ici';
    if (n === visitorName) return;
    const same = n.startsWith(visitorName) && visitorName !== 'Votre nom ici';
    visitorName = n;
    visitorLit = [...n].length;
    if (!same) visitorShown = 0;
    visitorShown = Math.min(visitorShown, visitorLit);
    redrawVisitor();
  }

  function setTrade(id: TradeId) {
    trade = id;
    if (!interiorTextures[id]) {
      const t = loader.load(interiorPhotos[id], () => { if (trade === id && interiorOn > 0.01) visitorMat.needsUpdate = true; });
      t.colorSpace = SRGBColorSpace; interiorTextures[id] = t;
    }
    if (interiorOn > 0.01) { visitorMat.map = interiorTextures[id]!; visitorMat.needsUpdate = true; }
  }

  function setInterior(v: number) {
    interiorOn = v;
    if (v > 0.01) {
      if (!interiorTextures[trade]) setTrade(trade);
      if (visitorMat.map !== interiorTextures[trade]) { visitorMat.map = interiorTextures[trade]!; visitorMat.needsUpdate = true; }
      visitorMat.color.set('#ffe0bd').multiplyScalar(0.12 + 0.8 * v);
    } else if (visitorMat.map) { visitorMat.map = null; visitorMat.color.set('#0b0c10'); visitorMat.needsUpdate = true; }
  }

  function setOpen(v: number) {
    const on = v > 0.5 ? 6 : 0;
    if (on !== openOn) { openOn = on; drawNeon(visitorOpen.ctx, visitorOpen.canvas.width, visitorOpen.canvas.height, 'Ouvert', NEON.mint, on); visitorOpen.texture.needsUpdate = true; }
  }

  function setSteps(values: number[]) {
    values.forEach((v, i) => {
      if (Math.abs(v - stepLit[i]) < 0.01) return;
      stepLit[i] = v;
      const l = stepLamps[i];
      l.globe.material = v > 0.5 ? lampGlobeOn : lampGlobeOff;
      (l.halo.material as MeshBasicMaterial).opacity = 0.9 * v;
      (l.pool.material as MeshBasicMaterial).opacity = 0.28 * v;
      if (l.light) l.light.intensity = 9 * v;
    });
  }

  function resize(w: number, h: number) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 58 : 42;
    camera.updateProjectionMatrix();
    composer?.setSize(w, h);
    bloom?.resolution.set(w / 2, h / 2);
  }

  let last = performance.now();
  function render(now = performance.now()) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    // allumage du nom lettre par lettre (≈ 14 lettres par seconde), avec un léger scintillement à l'arrivée
    if (visitorShown < visitorLit && visitorName !== 'Votre nom ici') {
      visitorShown = Math.min(visitorLit, visitorShown + dt * 14);
      const k = Math.floor(visitorShown);
      for (const sgn of [visitorFlat, visitorBlade]) {
        drawNeon(sgn.ctx, sgn.canvas.width, sgn.canvas.height, visitorName, NEON.pink, k, opts.reduce ? 1 : 0.75 + Math.random() * 0.25);
        sgn.texture.needsUpdate = true;
      }
    }
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  const tmp = new Vector3();
  /** Rectangle écran (px CSS) de la vitrine du visiteur, pour y poser la maquette HTML. */
  function windowRect(w: number, h: number) {
    const W = VISITOR_WINDOW;
    const xs: number[] = [], ys: number[] = [];
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      tmp.set(W.x + (dx * W.w) / 2, W.y + (dy * W.h) / 2, W.z).project(camera);
      xs.push(((tmp.x + 1) / 2) * w); ys.push(((1 - tmp.y) / 2) * h);
    }
    return { left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  }

  // compile tous les shaders d'avance : sinon chaque matériau qui entre dans le champ fait saccader le défilement
  const ready: Promise<void> = (async () => {
    try { await renderer.compileAsync(scene, camera); } catch { /* compilation à la volée */ }
  })();

  return { renderer, scene, camera, render, resize, setName, setTrade, setInterior, setOpen, setSteps, windowRect, signs, mirror, ready };
}
