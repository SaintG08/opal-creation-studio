// La Cité d'opale : une ville éco-futuriste de jour, entièrement procédurale (aucun modèle, aucune image).
// Tours organiques blanches en LatheGeometry avec terrasses plantées, plateformes en champignon,
// grand dôme géodésique de verre, passerelles courbes, rivière qui reflète le ciel, arbres en instances.
// La lumière prend les pastels du logo : ciel, verre irisé, arbres en fleurs, pollen.
// Chargé à la demande par main.ts (jamais dans le script principal). Bloom et ombres sur ordinateur seulement ;
// sur mobile, moitié des objets et aucun post-process.
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry,
  DirectionalLight, DoubleSide, Fog, HalfFloatType, HemisphereLight, IcosahedronGeometry, InstancedMesh, LatheGeometry,
  Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D,
  PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, Quaternion,
  RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry,
  TubeGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type SceneId = 'accueil' | 'concepts' | 'realisations' | 'offres' | 'composer';
type V3 = [number, number, number];
export interface View { pos: V3; look: V3 }

/** Un point de vue par scène : la caméra glisse de l'un à l'autre. */
export const VIEWS: Record<SceneId, View> = {
  accueil: { pos: [84, 46, 132], look: [-4, 24, -120] },
  concepts: { pos: [168, 50, 64], look: [34, 40, -150] },
  realisations: { pos: [-10, 26, -26], look: [-66, 16, -120] },
  offres: { pos: [-40, 122, 96], look: [12, 0, -150] },
  composer: { pos: [16, 8, 58], look: [-2, 15, -40] },
};

export interface CityOptions { mobile: boolean; bloom: boolean }
export interface City {
  camera: any; scene: any; renderer: any;
  /** shaders compilés : le premier rendu ne saccade pas */
  ready: Promise<void>;
  start(): void;
  /** saute directement à un point de vue (sans animation) */
  jump(id: SceneId): void;
  /** glisse vers un point de vue ; focus = centre de la zone libre de l'écran, en fractions (0..1) */
  goTo(id: SceneId, ms?: number): void;
  setFocus(fx: number, fy: number, ms?: number): void;
  /** entrée : la caméra part du fond de la brume (p = 0) et arrive au point de vue (p = 1) */
  intro(id: SceneId, p: number): void;
  setPaused(on: boolean): void;
  resize(): void;
  dispose(): void;
}

// ── aides ────────────────────────────────────────────────────
const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// caméra : départ et arrivée en douceur, sans rebond (un ease-out pur donnerait un à-coup au départ)
const glide = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t));
// entrée : la courbe du studio, cubic-bezier(.23, 1, .32, 1)
const easeOut = (x: number) => {
  if (x <= 0 || x >= 1) return clamp(x);
  const f = (t: number, a: number, b: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const s = 3 * (1 - 3 * 0.32 + 3 * 0.23) * t * t + 2 * (3 * 0.32 - 6 * 0.23) * t + 3 * 0.23;
    t = clamp(t - (f(t, 0.23, 0.32) - x) / s);
  }
  return f(t, 1, 1);
};
const canvas2d = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
};

// palette : nacre, verdure, eau et lumière du logo
const C = {
  white: '#f4f4ef', trunk: '#7d6f60', glass: '#bcd3f0', water: '#5aaac2', bird: '#4f5570',
  horizon: '#eaf1ef', haze: '#dfeaee', mid: '#b9d9ea', zenith: '#74afd9', sun: '#fff4dc',
  greens: ['#3f7c4f', '#4c8a57', '#5c9a62', '#356c45', '#6ea86a', '#457f51', '#7fb674'],
  grass: '#a9cb96',
  blossoms: ['#c9b8f2', '#b8a2ea', '#f3b9d8', '#eba6cb', '#a9ddf0', '#f4df92'],
  pastels: ['#c9b8f2', '#f3b9d8', '#a9ddf0', '#b5ebcf', '#f4df92'],
};

// ── la rivière ───────────────────────────────────────────────
const RIVER_PTS: [number, number][] = [
  [34, -620], [8, -470], [-14, -330], [14, -226], [-4, -140], [-20, -64], [-2, 10], [18, 74], [4, 150], [-8, 240],
];
const RIVER_N = 260;

// ── le plan de la cité (x, z, rayon de base, hauteur) ────────
type TowerKind = 'spire' | 'vase' | 'stack';
type Tower = { x: number; z: number; r: number; h: number; kind: TowerKind; sail?: boolean };
const TOWERS: Tower[] = [
  { x: 50, z: -62, r: 9, h: 104, kind: 'spire', sail: true },
  { x: 86, z: -112, r: 8, h: 86, kind: 'vase' },
  { x: 34, z: -152, r: 7.5, h: 124, kind: 'spire', sail: true },
  { x: 104, z: -36, r: 7, h: 60, kind: 'stack' },
  { x: -84, z: -38, r: 8, h: 80, kind: 'spire', sail: true },
  { x: -46, z: -16, r: 6.5, h: 50, kind: 'stack' },
  { x: -112, z: -96, r: 7, h: 94, kind: 'vase' },
  { x: 64, z: -214, r: 8, h: 98, kind: 'stack' },
  { x: -30, z: -236, r: 7, h: 112, kind: 'spire', sail: true },
  { x: -84, z: -204, r: 6.5, h: 72, kind: 'vase' },
  { x: 118, z: -172, r: 6.5, h: 76, kind: 'spire' },
  { x: -138, z: -156, r: 7, h: 86, kind: 'stack' },
  { x: 44, z: -318, r: 8, h: 132, kind: 'spire', sail: true },
  { x: 104, z: -286, r: 7, h: 100, kind: 'vase' },
  { x: -70, z: -318, r: 7, h: 118, kind: 'spire' },
  { x: 150, z: -100, r: 6, h: 58, kind: 'vase' },
  { x: -156, z: -46, r: 6, h: 66, kind: 'spire' },
  { x: 160, z: -240, r: 6.5, h: 90, kind: 'stack' },
  { x: -150, z: -270, r: 6.5, h: 96, kind: 'vase' },
  { x: 0, z: -420, r: 8, h: 140, kind: 'spire', sail: true },
];
type Mushroom = { x: number; z: number; h: number; r: number };
const MUSHROOMS: Mushroom[] = [
  { x: 30, z: -8, h: 22, r: 13 },
  { x: -44, z: -72, h: 30, r: 15 },
  { x: 74, z: -156, h: 40, r: 18 },
  { x: -56, z: -166, h: 26, r: 12 },
  { x: 118, z: -74, h: 18, r: 11 },
  { x: -116, z: -140, h: 36, r: 15 },
  { x: 42, z: -186, h: 54, r: 14 },
  { x: -104, z: -6, h: 20, r: 12 },
  { x: 8, z: -276, h: 44, r: 16 },
  { x: 132, z: -136, h: 30, r: 12 },
];
const DOME = { x: -70, z: -118, r: 32 };
const BRIDGES = [{ at: 0.535, h: 7 }, { at: 0.47, h: 15 }, { at: 0.405, h: 10 }, { at: 0.33, h: 22 }];
const SKYWALKS: [number, number, number][] = [[0, 1, 0.36], [4, 5, 0.42], [2, 7, 0.4], [0, 3, 0.55], [6, 11, 0.38]];
const SUN_DIR = new Vector3(0.52, 0.62, 0.42).normalize();

export function createCity(canvas: HTMLCanvasElement, opts: CityOptions): City {
  const { mobile } = opts;
  const useBloom = opts.bloom && !mobile;
  const rand = mulberry(20261130);

  // ── rendu ──
  const renderer = new WebGLRenderer({ canvas, antialias: !useBloom, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  if (!mobile) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // la cité est immobile : une seule passe d'ombres
  }
  const scene = new Scene();
  scene.background = new Color(C.horizon);
  scene.fog = new Fog(C.haze, 300, 1450);
  const camera = new PerspectiveCamera(42, 1, 1, 2400);

  const disposables: any[] = [];
  const keep = <T>(x: T) => { disposables.push(x); return x; };

  // ── ciel : dégradé de jour, bande pastel à l'horizon, halo du soleil ──
  const skyMat = keep(new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: {
      uHorizon: { value: new Color(C.horizon) }, uMid: { value: new Color(C.mid) }, uZenith: { value: new Color(C.zenith) },
      uSun: { value: new Color(C.sun) }, uSunDir: { value: SUN_DIR },
      uLav: { value: new Color('#e3d9f7') }, uPink: { value: new Color('#f6dcea') }, uMint: { value: new Color('#d9f0e4') },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uHorizon, uMid, uZenith, uSun, uSunDir, uLav, uPink, uMint; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.16, h));
        col = mix(col, uZenith, smoothstep(0.12, 0.75, h));
        float az = atan(d.x, -d.z);
        vec3 band = mix(uLav, uPink, smoothstep(-0.9, 0.2, az));
        band = mix(band, uMint, smoothstep(0.4, 1.4, az));
        col = mix(col, band, 0.55 * exp(-pow(max(h, 0.0) * 9.0, 2.0)) * step(-0.02, h));
        float s = max(dot(d, uSunDir), 0.0);
        col += uSun * (pow(s, 6.0) * 0.18 + pow(s, 90.0) * 0.55);
        if (h < 0.0) col = uHorizon;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const sky = new Mesh(keep(new SphereGeometry(2000, 48, 24)), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // environnement : le même ciel, filtré, éclaire la nacre et se reflète dans le verre et l'eau
  {
    const pm = new PMREMGenerator(renderer);
    const envScene = new Scene();
    const envSky = new Mesh(new SphereGeometry(10, 32, 16), skyMat);
    envScene.add(envSky);
    const ground = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2).translate(0, -1.5, 0), new MeshBasicMaterial({ color: '#b8d4b0' }));
    envScene.add(ground);
    const rt = pm.fromScene(envScene, 0.035);
    scene.environment = rt.texture;
    keep(rt);
    envSky.geometry.dispose();
    ground.geometry.dispose();
    (ground.material as any).dispose();
    pm.dispose();
  }

  // ── lumière ──
  const hemi = new HemisphereLight('#e3eef9', '#86ab88', 0.7);
  scene.add(hemi);
  const sun = new DirectionalLight('#fff3df', 3.0);
  sun.position.copy(SUN_DIR).multiplyScalar(420).add(new Vector3(0, 0, -140));
  sun.target.position.set(0, 0, -140);
  scene.add(sun, sun.target);
  if (!mobile) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -250, right: 250, top: 250, bottom: -250, near: 50, far: 900 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.9;
    sun.shadow.camera.updateProjectionMatrix();
  }

  // ── matériaux ──
  const white = keep(new MeshStandardMaterial({ color: C.white, roughness: 0.58, metalness: 0, envMapIntensity: 0.7 }));
  const leafMat = keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 }));
  const foliage = keep(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, envMapIntensity: 0.55 }));
  const trunkMat = keep(new MeshStandardMaterial({ color: C.trunk, roughness: 0.9 }));
  const glass = keep(mobile
    ? new MeshStandardMaterial({ color: C.glass, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.55, envMapIntensity: 1.6, side: DoubleSide, depthWrite: false })
    : new MeshPhysicalMaterial({
      color: C.glass, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.52, envMapIntensity: 1.8, side: DoubleSide, depthWrite: false,
      iridescence: 1, iridescenceIOR: 1.38, iridescenceThicknessRange: [180, 640], clearcoat: 0.4,
    }));

  // ── rivière ──
  const curve = new CatmullRomCurve3(RIVER_PTS.map(([x, z]) => new Vector3(x, 0, z)), false, 'catmullrom', 0.5);
  const rs = curve.getSpacedPoints(RIVER_N);
  const halfW = (i: number) => 10.5 + 2.6 * Math.sin(i * 0.071) + 1.2 * Math.sin(i * 0.23);
  const rTan = (i: number) => {
    const a = rs[Math.max(0, i - 1)], b = rs[Math.min(RIVER_N, i + 1)];
    return new Vector3(b.x - a.x, 0, b.z - a.z).normalize();
  };
  const rNorm = (i: number) => { const t = rTan(i); return new Vector3(-t.z, 0, t.x); };
  function nearRiver(x: number, z: number) {
    let best = Infinity, bi = 0;
    for (let i = 0; i <= RIVER_N; i++) {
      const dx = rs[i].x - x, dz = rs[i].z - z, d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    return { d: Math.sqrt(best), i: bi };
  }
  // les tours et plateformes s'écartent de l'eau si besoin
  for (const t of [...TOWERS, ...MUSHROOMS]) {
    const n = nearRiver(t.x, t.z), min = halfW(n.i) + t.r + 6;
    if (n.d < min) {
      const p = rs[n.i], dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz) || 1;
      t.x = p.x + (dx / l) * min;
      t.z = p.z + (dz / l) * min;
    }
  }

  // normal map d'ondulations (pavable), décalée à chaque image
  const ripple = (() => {
    const N = 256, [c, g] = canvas2d(N, N), img = g.createImageData(N, N);
    const hgt = (x: number, y: number) => {
      const u = (x / N) * Math.PI * 2, v = (y / N) * Math.PI * 2;
      return Math.sin(u * 3 + Math.sin(v * 2) * 1.2) * 0.5 + Math.sin(v * 5 + u) * 0.3 + Math.sin((u + v) * 7) * 0.12 + Math.sin(u * 11 - v * 4) * 0.08;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1);
      const nx = -dx * 2.2, ny = -dy * 2.2, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
      img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(2, 30);
    return keep(t);
  })();
  const waterMat = keep(new MeshStandardMaterial({
    color: C.water, roughness: 0.05, metalness: 0.45, envMapIntensity: 1.5,
    normalMap: ripple, normalScale: new Vector2(0.28, 0.28), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= RIVER_N; i++) {
      const p = rs[i], n = rNorm(i), w = halfW(i);
      pos.push(p.x - n.x * w, 0.12, p.z - n.z * w, p.x + n.x * w, 0.12, p.z + n.z * w);
      uv.push(0, i / RIVER_N, 1, i / RIVER_N);
      if (i < RIVER_N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const water = new Mesh(keep(g), waterMat);
    water.receiveShadow = !mobile;
    scene.add(water);
  }

  // ── sol peint : prairies, promenades le long de l'eau, places, jardins ronds ──
  const G = { x0: -340, z0: -560, size: 700 };
  {
    const S = mobile ? 1024 : 2048, [c, g] = canvas2d(S, S), k = S / G.size;
    const X = (x: number) => (x - G.x0) * k, Z = (z: number) => (z - G.z0) * k;
    g.fillStyle = C.grass;
    g.fillRect(0, 0, S, S);
    const blot = (x: number, z: number, r: number, col: string, a: number) => {
      const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * k);
      gr.addColorStop(0, col.replace('A', String(a)));
      gr.addColorStop(1, col.replace('A', '0'));
      g.fillStyle = gr;
      g.beginPath(); g.arc(X(x), Z(z), r * k, 0, Math.PI * 2); g.fill();
    };
    for (let i = 0; i < 260; i++) {
      const x = G.x0 + rand() * G.size, z = G.z0 + rand() * G.size, r = 10 + rand() * 40;
      blot(x, z, r, rand() < 0.55 ? 'rgba(118,170,112,A)' : 'rgba(196,222,178,A)', 0.35 + rand() * 0.3);
    }
    // promenades claires et berges
    const strokeRiver = (extra: number, col: string) => {
      g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 0; i < RIVER_N; i++) {
        g.lineWidth = (halfW(i) + extra) * 2 * k;
        g.beginPath(); g.moveTo(X(rs[i].x), Z(rs[i].z)); g.lineTo(X(rs[i + 1].x), Z(rs[i + 1].z)); g.stroke();
      }
    };
    strokeRiver(9, '#e9ece4');
    strokeRiver(4.5, '#dfe6dc');
    strokeRiver(0.5, '#7fb3ba');
    // allées entre les tours
    g.strokeStyle = 'rgba(236,239,232,0.9)'; g.lineWidth = 3.2 * k;
    for (let i = 0; i < TOWERS.length - 1; i += 1) {
      const a = TOWERS[i], b = TOWERS[(i * 7 + 3) % TOWERS.length];
      if (Math.hypot(a.x - b.x, a.z - b.z) > 140) continue;
      g.beginPath(); g.moveTo(X(a.x), Z(a.z));
      g.quadraticCurveTo(X((a.x + b.x) / 2 + 20), Z((a.z + b.z) / 2 - 10), X(b.x), Z(b.z)); g.stroke();
    }
    // places autour des tours, jardins ronds
    for (const t of TOWERS) {
      g.fillStyle = '#eef0ea'; g.beginPath(); g.arc(X(t.x), Z(t.z), (t.r + 7) * k, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#b3d3ae'; g.lineWidth = 2 * k; g.beginPath(); g.arc(X(t.x), Z(t.z), (t.r + 5) * k, 0, Math.PI * 2); g.stroke();
    }
    for (let i = 0; i < 34; i++) {
      const x = -220 + rand() * 440, z = -440 + rand() * 520;
      if (nearRiver(x, z).d < 24) continue;
      const r = 5 + rand() * 7;
      g.fillStyle = '#e7ece2'; g.beginPath(); g.arc(X(x), Z(z), (r + 1.6) * k, 0, Math.PI * 2); g.fill();
      g.fillStyle = rand() < 0.5 ? '#8fbf8c' : '#a3cb9a'; g.beginPath(); g.arc(X(x), Z(z), r * k, 0, Math.PI * 2); g.fill();
    }
    // le jardin sous le dôme
    blot(DOME.x, DOME.z, DOME.r, 'rgba(120,178,126,A)', 0.9);
    const tex = keep(new CanvasTexture(c));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const groundMat = keep(new MeshStandardMaterial({ map: tex, roughness: 1, envMapIntensity: 0.4 }));
    const ground = new Mesh(keep(new PlaneGeometry(G.size, G.size).rotateX(-Math.PI / 2).translate(G.x0 + G.size / 2, 0, G.z0 + G.size / 2)), groundMat);
    ground.receiveShadow = !mobile;
    scene.add(ground);
    const far = new Mesh(keep(new PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2).translate(0, -0.15, -300)), keep(new MeshStandardMaterial({ color: C.grass, roughness: 1 })));
    scene.add(far);
  }

  // ── géométries à fusionner, par matériau ──
  const whites: BufferGeometry[] = [], greens: BufferGeometry[] = [], glasses: BufferGeometry[] = [];
  const tint = (g: BufferGeometry, col: string) => {
    const c = new Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new BufferAttribute(a, 3));
    return g;
  };
  const green = (g: BufferGeometry) => greens.push(tint(g, C.greens[Math.floor(rand() * 4)]));

  // instances : buissons (terrasses, haies) et arbres
  type Bush = { x: number; y: number; z: number; s: number; sy: number; col: string };
  type Tree = { x: number; y: number; z: number; s: number; h: number; col: string };
  const bushes: Bush[] = [], trees: Tree[] = [];
  const greenTone = (dark = 0) => {
    const c = new Color(C.greens[Math.floor(rand() * C.greens.length)]);
    c.offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.08 - dark);
    return '#' + c.getHexString();
  };
  const blossomOr = (p: number) => (rand() < p ? C.blossoms[Math.floor(rand() * C.blossoms.length)] : greenTone());

  const density = mobile ? 0.5 : 1;
  function terrace(x: number, y: number, z: number, r: number, full = true) {
    whites.push(new CylinderGeometry(r + 0.7, r + 0.15, 0.6, mobile ? 26 : 40, 1).translate(x, y, z));
    green(new TorusGeometry(r + 0.15, 0.7, 5, mobile ? 26 : 40).rotateX(Math.PI / 2).scale(1, 0.75, 1).translate(x, y + 0.45, z));
    hedge(x, y, z, r, full ? 1 : 0.55);
  }
  // une haie continue sur le bord d'un anneau, et des retombées de lierre accrochées dessous
  function hedge(x: number, y: number, z: number, r: number, fill = 1, vines = 0.2) {
    const n = Math.max(8, Math.round(r * 5.4 * density * fill));
    const span = Math.PI * 2 * Math.min(1, fill), from = rand() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = from + (i / n) * span + (rand() - 0.5) * 0.12, rr = r + 0.15 + rand() * 0.45;
      bushes.push({ x: x + Math.cos(a) * rr, y: y + 0.8, z: z + Math.sin(a) * rr, s: 0.95 + rand() * 0.55, sy: 0.85 + rand() * 0.35, col: blossomOr(0.07) });
      if (rand() < vines) trail(x + Math.cos(a) * (r + 0.6), y + 0.1, z + Math.sin(a) * (r + 0.6), 2 + Math.floor(rand() * 3));
    }
  }
  // une retombée de lierre : quelques touffes de plus en plus petites, l'une sous l'autre
  function trail(x: number, y: number, z: number, n: number) {
    const col = greenTone(0.06);
    for (let k = 0, s = 0.46; k < n; k++, s *= 0.8) {
      y -= s * 1.25;
      bushes.push({ x: x + (rand() - 0.5) * 0.25, y, z: z + (rand() - 0.5) * 0.25, s, sy: 1.15, col });
    }
  }

  // ── tours ──
  const segs = mobile ? 28 : 44;
  const towerRadius = (t: Tower, y: number) => {
    const u = clamp(y / t.h);
    if (t.kind === 'spire') return t.r * Math.pow(1 - u, 0.8) * (1 + 0.2 * Math.sin(Math.PI * u)) + 0.4;
    if (t.kind === 'vase') return t.r * (0.42 + 0.78 * Math.pow(Math.sin(Math.PI * (0.1 + 0.74 * u)), 1.6));
    return t.r * (1 - 0.36 * u) + 1.15 * Math.pow(Math.max(0, Math.sin(((y / 4.4) + 0.25) * Math.PI * 2)), 0.6);
  };
  for (const t of TOWERS) {
    const steps = t.kind === 'stack' ? Math.ceil(t.h / 0.55) : 48, pts: Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const y = (i / steps) * t.h;
      pts.push(new Vector2(Math.max(0.05, towerRadius(t, y)), y));
    }
    if (t.kind === 'spire') { pts.push(new Vector2(0.35, t.h + 3), new Vector2(0.05, t.h + 14)); }
    else pts.push(new Vector2(0.05, t.h + 0.6));
    whites.push(new LatheGeometry(pts, segs).translate(t.x, 0, t.z));

    if (t.kind === 'stack') {
      for (let y = 4.4 * 1.0; y < t.h - 2; y += 4.4 * (mobile ? 3 : 2)) {
        const r = towerRadius(t, y) + 0.1;
        green(new TorusGeometry(r, 0.55, 5, segs).rotateX(Math.PI / 2).scale(1, 0.7, 1).translate(t.x, y + 0.5, t.z));
        hedge(t.x, y, t.z, r - 0.2, 1, 0.12);
      }
    } else {
      const step = t.kind === 'spire' ? (mobile ? 11 : 6) : (mobile ? 18 : 10);
      for (let y = 8; y < t.h * (t.kind === 'spire' ? 0.84 : 0.9); y += step) terrace(t.x, y, t.z, towerRadius(t, y) + 0.4, t.kind !== 'spire' || y < t.h * 0.6);
    }
    if (t.kind === 'vase') {
      // couronne plantée au sommet
      const r = towerRadius(t, t.h) + 3.5;
      whites.push(new CylinderGeometry(r, r - 1.6, 1.4, segs).translate(t.x, t.h, t.z));
      whites.push(new TorusGeometry(r - 0.1, 0.5, 6, segs).rotateX(Math.PI / 2).translate(t.x, t.h + 0.7, t.z));
      green(new CylinderGeometry(r - 0.6, r - 0.6, 0.5, segs).translate(t.x, t.h + 0.85, t.z));
      for (let i = 0; i < 3; i++) {
        const a = rand() * Math.PI * 2, rr = rand() * (r - 3);
        trees.push({ x: t.x + Math.cos(a) * rr, y: t.h + 1, z: t.z + Math.sin(a) * rr, s: 1.6 + rand() * 0.8, h: 2.2, col: blossomOr(0.25) });
      }
    }
    if (t.sail) {
      // voile de verre irisé qui épouse la tour, tournée vers la ville
      const sp: Vector2[] = [];
      for (let i = 0; i <= 32; i++) {
        const y = t.h * (0.05 + 0.86 * (i / 32));
        sp.push(new Vector2(towerRadius(t, y) * 1.08 + 1.1, y));
      }
      const face = Math.atan2(VIEWS.accueil.pos[0] - t.x, VIEWS.accueil.pos[2] - t.z) + (rand() - 0.5) * 1.6;
      glasses.push(new LatheGeometry(sp, 24, face - 1, 2).translate(t.x, 0, t.z));
    }
    // jardinière au pied de la tour
    whites.push(new TorusGeometry(t.r + 4.5, 0.45, 6, segs).rotateX(Math.PI / 2).translate(t.x, 0.4, t.z));
    const nb = Math.round((t.r + 4) * 1.6 * density);
    for (let i = 0; i < nb; i++) {
      const a = rand() * Math.PI * 2, rr = t.r + 3.2 + rand() * 1.6;
      bushes.push({ x: t.x + Math.cos(a) * rr, y: 0.8, z: t.z + Math.sin(a) * rr, s: 0.8 + rand() * 0.9, sy: 0.9, col: blossomOr(0.12) });
    }
  }

  // ── plateformes en champignon ──
  for (const m of MUSHROOMS) {
    const pts: Vector2[] = [];
    for (let i = 0; i <= 30; i++) {
      const u = i / 30;
      pts.push(new Vector2(1.7 + 1.4 * Math.pow(1 - u, 3) + (m.r * 0.62) * Math.pow(u, 4.2), u * m.h));
    }
    whites.push(new LatheGeometry(pts, segs).translate(m.x, 0, m.z));
    whites.push(new CylinderGeometry(m.r, m.r * 0.66, 2.4, segs * 2).translate(m.x, m.h + 0.4, m.z));
    whites.push(new TorusGeometry(m.r - 0.2, 0.62, 8, segs * 2).rotateX(Math.PI / 2).translate(m.x, m.h + 1.6, m.z));
    green(new CylinderGeometry(m.r - 0.9, m.r - 0.9, 0.5, segs * 2).translate(m.x, m.h + 1.75, m.z));
    const nt = Math.round((m.r / 3) * (mobile ? 0.6 : 1)) + 1;
    for (let i = 0; i < nt; i++) {
      const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * (m.r - 3.5);
      trees.push({ x: m.x + Math.cos(a) * rr, y: m.h + 2, z: m.z + Math.sin(a) * rr, s: 1.5 + rand() * 1.4, h: 2 + rand() * 1.5, col: blossomOr(0.22) });
    }
    const nb = Math.round(m.r * 4.6 * density);
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + (rand() - 0.5) * 0.1, rr = m.r - 1.1;
      bushes.push({ x: m.x + Math.cos(a) * rr, y: m.h + 2.3, z: m.z + Math.sin(a) * rr, s: 0.75 + rand() * 0.6, sy: 0.85, col: blossomOr(0.1) });
      if (rand() < 0.2) trail(m.x + Math.cos(a) * (rr + 1), m.h + 1.4, m.z + Math.sin(a) * (rr + 1), 3 + Math.floor(rand() * 3));
    }
  }

  // ── passerelles sur la rivière, et entre les tours ──
  const tube = (pts: Vector3[], r: number, n = 64, radial = 8) => new TubeGeometry(new CatmullRomCurve3(pts), n, r, radial, false);
  for (const b of BRIDGES) {
    const i = Math.round(b.at * RIVER_N), p = rs[i], n = rNorm(i), tg = rTan(i), L = halfW(i) + 14;
    const at = (s: number, y: number, side = 0, up = 0) => new Vector3(p.x + n.x * s * L + tg.x * side, y + up, p.z + n.z * s * L + tg.z * side);
    const arch = (side: number, up: number) => [at(-1, 0.4, side, up), at(-0.55, b.h * 0.78, side, up), at(0, b.h, side, up), at(0.55, b.h * 0.78, side, up), at(1, 0.4, side, up)];
    whites.push(tube(arch(0, 0), 1.0, 72, 10).scale(1, 1, 1));
    whites.push(tube(arch(1.25, 1.2), 0.14, 72, 5), tube(arch(-1.25, 1.2), 0.14, 72, 5));
    green(tube(arch(0, 0.85), 0.34, 72, 5));
  }
  for (const [ia, ib, f] of SKYWALKS) {
    const a = TOWERS[ia], b = TOWERS[ib], y = Math.min(a.h, b.h) * f;
    const ra = towerRadius(a, y), rb = towerRadius(b, y), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    const ux = dx / l, uz = dz / l, bow = 12 * (rand() < 0.5 ? 1 : -1);
    const A = new Vector3(a.x + ux * ra, y, a.z + uz * ra), B = new Vector3(b.x - ux * rb, y + 2, b.z - uz * rb);
    const M = new Vector3((A.x + B.x) / 2 - uz * bow, y + 1, (A.z + B.z) / 2 + ux * bow);
    const pts = [A, A.clone().lerp(M, 0.5).setY(y + 0.4), M, M.clone().lerp(B, 0.5).setY(y + 1.6), B];
    whites.push(tube(pts, 0.95, 80, 10));
    green(tube(pts.map((p) => p.clone().setY(p.y + 0.85)), 0.42, 80, 5));
  }

  // ── dôme géodésique : coque de verre irisé et structure ──
  const strutMatrices: Matrix4[] = [];
  {
    const ico = new IcosahedronGeometry(DOME.r, mobile ? 2 : 3), p = ico.attributes.position.array as Float32Array;
    const keepTri: number[] = [], edges = new Map<string, [Vector3, Vector3]>();
    const key = (v: Vector3) => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
    for (let i = 0; i < p.length; i += 9) {
      const v = [0, 1, 2].map((k) => new Vector3(p[i + k * 3], p[i + k * 3 + 1], p[i + k * 3 + 2]));
      if ((v[0].y + v[1].y + v[2].y) / 3 < -0.6) continue;
      keepTri.push(...p.slice(i, i + 9));
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3];
        if (Math.min(a.y, b.y) < -0.4) continue;
        const kk = [key(a), key(b)].sort().join('|');
        if (!edges.has(kk)) edges.set(kk, [a, b]);
      }
    }
    ico.dispose();
    const shell = new BufferGeometry();
    shell.setAttribute('position', new BufferAttribute(new Float32Array(keepTri), 3));
    shell.computeVertexNormals();
    const uvs = new Float32Array((keepTri.length / 3) * 2);
    shell.setAttribute('uv', new BufferAttribute(uvs, 2));
    shell.translate(DOME.x, 0, DOME.z);
    glasses.push(shell);
    const up = new Vector3(0, 1, 0), q = new Quaternion(), s = new Vector3();
    for (const [a, b] of edges.values()) {
      const d = b.clone().sub(a), len = d.length();
      q.setFromUnitVectors(up, d.normalize());
      const mid = a.clone().add(b).multiplyScalar(0.5).add(new Vector3(DOME.x, 0, DOME.z));
      strutMatrices.push(new Matrix4().compose(mid, q, s.set(1, len, 1)));
    }
    whites.push(new TorusGeometry(DOME.r + 0.2, 1.1, 8, 96).rotateX(Math.PI / 2).translate(DOME.x, 0.5, DOME.z));
    // la serre : arbres en fleurs et une petite tour sous la coupole
    for (let i = 0; i < (mobile ? 16 : 34); i++) {
      const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * (DOME.r - 8);
      trees.push({ x: DOME.x + Math.cos(a) * rr, y: 0, z: DOME.z + Math.sin(a) * rr, s: 2 + rand() * 2.2, h: 3 + rand() * 4, col: blossomOr(0.4) });
    }
  }

  // ── arbres au sol : allées le long des berges, puis la ville ──
  const blocked = (x: number, z: number) => {
    const n = nearRiver(x, z);
    if (n.d < halfW(n.i) + 5) return true;
    for (const t of TOWERS) if (Math.hypot(t.x - x, t.z - z) < t.r + 7.5) return true;
    for (const m of MUSHROOMS) if (Math.hypot(m.x - x, m.z - z) < 4.5) return true;
    const dd = Math.hypot(DOME.x - x, DOME.z - z);
    if (dd < DOME.r + 3) return true;
    return false;
  };
  for (let i = 2; i < RIVER_N - 2; i += mobile ? 4 : 2) {
    for (const side of [-1, 1]) {
      const p = rs[i], n = rNorm(i), o = halfW(i) + 7 + rand() * 2.5;
      const x = p.x + n.x * o * side, z = p.z + n.z * o * side;
      if (z > 160 || blocked(x, z)) continue;
      trees.push({ x, y: 0, z, s: 2.2 + rand() * 1.4, h: 2.4 + rand() * 1.5, col: blossomOr(0.08) });
      if (rand() < 0.6) bushes.push({ x: p.x + n.x * (halfW(i) + 2.5) * side, y: 0.6, z: p.z + n.z * (halfW(i) + 2.5) * side, s: 1 + rand() * 0.6, sy: 0.8, col: greenTone() });
    }
  }
  const target = mobile ? 520 : 1150;
  for (let tries = 0; trees.length < target && tries < 9000; tries++) {
    const x = -300 + rand() * 600, z = -520 + rand() * 640;
    const far = Math.abs(x) > 190 || z < -360;
    if (far && rand() < 0.5) continue;
    if (blocked(x, z)) continue;
    const big = rand() < 0.2;
    trees.push({ x, y: 0, z, s: (big ? 3.6 : 2.2) + rand() * 1.6, h: (big ? 4 : 2.2) + rand() * 2, col: blossomOr(0.07) });
  }
  // rive basse : une haie de buissons le long des quais
  for (let i = 0; i <= RIVER_N; i++) {
    for (const side of [-1, 1]) {
      const p = rs[i], n = rNorm(i), w = halfW(i) + 0.9;
      if (i % 2 === 0) bushes.push({ x: p.x + n.x * w * side, y: 0.5, z: p.z + n.z * w * side, s: 0.6 + rand() * 0.4, sy: 0.7, col: greenTone(0.02) });
    }
  }
  // quais blancs
  for (const side of [-1, 1]) {
    const pts = rs.filter((_, i) => i % 3 === 0).map((p, j) => {
      const i = Math.min(RIVER_N, j * 3), n = rNorm(i);
      return new Vector3(p.x + n.x * halfW(i) * side, 0.35, p.z + n.z * halfW(i) * side);
    });
    whites.push(tube(pts, 0.55, RIVER_N, 6));
  }

  // ── tours lointaines, dans la brume ──
  for (let i = 0; i < (mobile ? 14 : 26); i++) {
    const a = -1.2 + (i / (mobile ? 13 : 25)) * 2.4 + (rand() - 0.5) * 0.08, d = 520 + rand() * 260;
    const x = Math.sin(a) * d, z = -200 - Math.cos(a) * d, h = 60 + rand() * 120, r = 6 + rand() * 6;
    const pts = [new Vector2(r, 0), new Vector2(r * 0.85, h * 0.4), new Vector2(r * 0.5, h * 0.8), new Vector2(0.4, h), new Vector2(0.05, h + 8)];
    whites.push(new LatheGeometry(pts, 12).translate(x, 0, z));
  }

  // ── fusion et maillages ──
  const whiteMesh = new Mesh(keep(mergeGeometries(whites)!), white);
  whites.forEach((g) => g.dispose());
  const greenMesh = new Mesh(keep(mergeGeometries(greens)!), leafMat);
  greens.forEach((g) => g.dispose());
  const glassMesh = new Mesh(keep(mergeGeometries(glasses.map((g) => (g.index ? g.toNonIndexed() : g)))!), glass);
  glasses.forEach((g) => g.dispose());
  glassMesh.renderOrder = 2;
  whiteMesh.castShadow = whiteMesh.receiveShadow = !mobile;
  greenMesh.receiveShadow = !mobile;
  scene.add(whiteMesh, greenMesh, glassMesh);

  const struts = new InstancedMesh(keep(new CylinderGeometry(0.2, 0.2, 1, 4, 1, true)), white, strutMatrices.length);
  strutMatrices.forEach((m, i) => struts.setMatrixAt(i, m));
  struts.castShadow = !mobile;
  scene.add(struts);

  // feuillage : des boules bosselées aux normales lissées (douces à la lumière, sans facettes)
  const blob = (r: number, seed: number, detail = 1) => {
    const g = mergeVertices(new IcosahedronGeometry(r, detail).deleteAttribute('normal').deleteAttribute('uv'));
    const p = g.attributes.position as BufferAttribute, v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = 1 + 0.09 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.7 - seed) + 0.06 * Math.sin(v.y * 4.3 + seed * 2);
      v.multiplyScalar(n);
      p.setXYZ(i, v.x, v.y * 0.92, v.z);
    }
    g.computeVertexNormals();
    return g;
  };
  const dummy = new Object3D(), col = new Color();
  const bushGeo = keep(blob(1, 0.7));
  const bushMesh = new InstancedMesh(bushGeo, foliage, bushes.length);
  bushes.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, rand() * 6, 0);
    dummy.scale.set(b.s, b.s * b.sy, b.s);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(i, dummy.matrix);
    bushMesh.setColorAt(i, col.set(b.col));
  });
  bushMesh.receiveShadow = !mobile;
  scene.add(bushMesh);

  // un arbre : trois masses de feuillage (fusionnées) sur un tronc
  const crown = keep(mergeGeometries([
    blob(1, 1.3, mobile ? 1 : 2),
    blob(0.72, 2.1, mobile ? 1 : 2).translate(0.62, -0.18, 0.2),
    blob(0.66, 3.4, mobile ? 1 : 2).translate(-0.5, -0.1, -0.42),
  ])!);
  const trunkGeo = keep(new CylinderGeometry(0.16, 0.26, 1, 5).translate(0, 0.5, 0));
  const crownMesh = new InstancedMesh(crown, foliage, trees.length);
  const trunkMesh = new InstancedMesh(trunkGeo, trunkMat, trees.length);
  trees.forEach((t, i) => {
    const rot = rand() * 6.28;
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(t.s, t.h + t.s * 0.4, t.s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, t.y + t.h + t.s * 0.75, t.z);
    dummy.scale.set(t.s, t.s * (0.85 + rand() * 0.3), t.s);
    dummy.updateMatrix();
    crownMesh.setMatrixAt(i, dummy.matrix);
    crownMesh.setColorAt(i, col.set(t.col));
  });
  crownMesh.castShadow = trunkMesh.castShadow = !mobile;
  crownMesh.receiveShadow = !mobile;
  scene.add(trunkMesh, crownMesh);

  // ── vie : oiseaux, nuages, pollen ──
  const birdGeo = new BufferGeometry();
  birdGeo.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0.5, -1.4, 0.35, -0.2, 0, 0, -0.3, 0, 0, 0.5, 0, 0, -0.3, 1.4, 0.35, -0.2]), 3));
  birdGeo.computeVertexNormals();
  keep(birdGeo);
  const BIRDS = 18;
  const birds = new InstancedMesh(birdGeo, keep(new MeshBasicMaterial({ color: C.bird, side: DoubleSide })), BIRDS);
  const birdData = Array.from({ length: BIRDS }, (_, i) => ({
    flock: i % 2, a: rand() * 0.5, r: (i % 2 ? 120 : 80) + rand() * 14, y: (i % 2 ? 92 : 70) + rand() * 8, ph: rand() * 6.28, sp: 0.9 + rand() * 0.2,
  }));
  birds.frustumCulled = false;
  scene.add(birds);

  const cloudTex = (() => {
    const [c, g] = canvas2d(256, 128);
    for (let i = 0; i < 26; i++) {
      const x = 40 + rand() * 176, y = 50 + rand() * 40 - Math.abs(x - 128) * 0.12, r = 18 + rand() * 30;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 256, 128);
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return keep(t);
  })();
  const clouds: any[] = [];
  for (let i = 0; i < (mobile ? 5 : 9); i++) {
    const s = new Sprite(keep(new SpriteMaterial({ map: cloudTex, fog: false, depthWrite: false, transparent: true, opacity: 0.75 + rand() * 0.25 })));
    const a = -1 + rand() * 2;
    s.position.set(Math.sin(a) * 900, 170 + rand() * 170, -200 - Math.cos(a) * 900);
    s.scale.set(380 + rand() * 260, 150 + rand() * 60, 1);
    s.userData.v = 1.2 + rand() * 1.6;
    clouds.push(s);
    scene.add(s);
  }
  const sunGlow = (() => {
    const [c, g] = canvas2d(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,250,236,0.9)');
    gr.addColorStop(0.25, 'rgba(250,232,200,0.35)');
    gr.addColorStop(0.6, 'rgba(243,200,222,0.12)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    const s = new Sprite(keep(new SpriteMaterial({ map: keep(t), fog: false, depthWrite: false, transparent: true, blending: AdditiveBlending, opacity: 0.7 })));
    s.position.copy(SUN_DIR).multiplyScalar(1500);
    s.scale.set(900, 900, 1);
    return s;
  })();
  scene.add(sunGlow);

  const MOTES = mobile ? 90 : 220;
  const motePos = new Float32Array(MOTES * 3), moteCol = new Float32Array(MOTES * 3), moteBase: number[] = [];
  for (let i = 0; i < MOTES; i++) {
    const x = -160 + rand() * 320, y = 4 + rand() * 60, z = -260 + rand() * 360;
    moteBase.push(x, y, z, rand() * 6.28);
    col.set(C.pastels[i % C.pastels.length]);
    moteCol.set([col.r, col.g, col.b], i * 3);
  }
  const moteGeo = keep(new BufferGeometry());
  moteGeo.setAttribute('position', new BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new BufferAttribute(moteCol, 3));
  const moteTex = (() => {
    const [c, g] = canvas2d(32, 32), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return keep(new CanvasTexture(c));
  })();
  const motes = new Points(moteGeo, keep(new PointsMaterial({ size: 0.9, map: moteTex, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, sizeAttenuation: true })));
  motes.frustumCulled = false;
  scene.add(motes);

  // ── post-process (ordinateur) ──
  let composer: any = null;
  if (useBloom) {
    const rt = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new Vector2(256, 256), 0.16, 0.42, 0.95));
    composer.addPass(new OutputPass());
  }

  // ── caméra : point de vue, glissement, dérive lente, cadrage décalé ──
  type Shot = { pos: Vector3; look: Vector3 };
  const shot = (id: SceneId): Shot => {
    const v = VIEWS[id], look = new Vector3(...v.look), pos = new Vector3(...v.pos);
    // en portrait, on recule un peu pour garder la cité lisible
    const k = aspect < 1 ? 1 + 0.42 * (1 - aspect) : 1;
    return { pos: clearOf(look.clone().add(pos.sub(look).multiplyScalar(k))), look };
  };
  // la caméra ne se pose jamais dans une tour, une plateforme ou la cime des arbres
  const clearOf = (p: Vector3) => {
    for (const m of MUSHROOMS) {
      if (Math.hypot(p.x - m.x, p.z - m.z) < m.r + 8 && p.y < m.h + 16) p.y = m.h + 16;
    }
    for (const t of TOWERS) {
      const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz) || 1, min = t.r + 12;
      if (d < min && p.y < t.h + 10) { p.x = t.x + (dx / d) * min; p.z = t.z + (dz / d) * min; }
    }
    p.y = Math.max(p.y, nearRiver(p.x, p.z).d < 12 ? 6 : 15);
    return p;
  };
  let W = 1, H = 1, aspect = 1;
  let current: SceneId = 'accueil';
  const base: Shot = { pos: new Vector3(), look: new Vector3() };
  let move: { from: Shot; to: SceneId; t0: number; ms: number } | null = null;
  let focus = { x: 0.5, y: 0.5 }, focusMove: { fx: number; fy: number; tx: number; ty: number; t0: number; ms: number } | null = null;
  let introP: number | null = null;
  const look = new Vector3(), drift = new Vector3();

  function frameCamera(now: number) {
    if (introP !== null) {
      const to = shot(current), from = introFrom(to), e = easeOut(introP);
      base.pos.lerpVectors(from.pos, to.pos, e);
      base.look.lerpVectors(from.look, to.look, e);
    } else if (move) {
      const u = clamp((now - move.t0) / move.ms), e = glide(u), to = shot(move.to);
      base.pos.lerpVectors(move.from.pos, to.pos, e);
      base.look.lerpVectors(move.from.look, to.look, e);
      // un léger arc vers le haut pendant le trajet
      base.pos.y += Math.sin(Math.PI * e) * Math.min(22, move.from.pos.distanceTo(to.pos) * 0.12);
      if (u >= 1) move = null;
    } else {
      const s = shot(current);
      base.pos.copy(s.pos);
      base.look.copy(s.look);
    }
    if (focusMove) {
      const u = clamp((now - focusMove.t0) / focusMove.ms), e = glide(u);
      focus = { x: focusMove.fx + (focusMove.tx - focusMove.fx) * e, y: focusMove.fy + (focusMove.ty - focusMove.fy) * e };
      if (u >= 1) focusMove = null;
    }
    const t = now / 1000;
    drift.set(Math.sin(t * 0.11) * 2.2, Math.sin(t * 0.083 + 1) * 1.1, Math.cos(t * 0.097) * 1.8);
    camera.position.copy(base.pos).add(drift);
    look.copy(base.look).add(drift.set(Math.sin(t * 0.07) * 1.6, Math.sin(t * 0.05) * 0.6, 0));
    camera.lookAt(look);
    camera.setViewOffset(W, H, W * (0.5 - focus.x), H * (0.5 - focus.y), W, H);
  }
  const introFrom = (to: Shot): Shot => {
    const back = to.pos.clone().sub(to.look);
    return { pos: to.look.clone().add(back.multiplyScalar(1.75)).add(new Vector3(0, -10, 0)), look: to.look.clone().add(new Vector3(0, 10, 0)) };
  };

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    if (!w || !h) return;
    W = w; H = h; aspect = w / h;
    const pr = Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(pr);
    composer?.setSize(w, h);
    const hfov = 66;
    camera.fov = clamp((2 * Math.atan(Math.tan((hfov * Math.PI) / 360) / aspect) * 180) / Math.PI, 38, 70);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  // ── boucle ──
  let raf = 0, running = false, paused = false, last = 0, frameNo = 0;
  const birdQ = new Quaternion(), birdUp = new Vector3(0, 1, 0);
  function animate(now: number) {
    const t = now / 1000, dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    ripple.offset.y -= dt * 0.012;
    ripple.offset.x = Math.sin(t * 0.2) * 0.02;
    for (const s of clouds) {
      s.position.x += s.userData.v * dt;
      if (s.position.x > 1100) s.position.x = -1100;
    }
    birdData.forEach((b, i) => {
      const cx = b.flock ? 30 : -40, cz = b.flock ? -150 : -90, ang = t * 0.05 * b.sp * (b.flock ? 1 : -1) + b.a + b.flock * 2;
      const x = cx + Math.cos(ang) * b.r, z = cz + Math.sin(ang) * b.r;
      dummy.position.set(x, b.y + Math.sin(t * 0.4 + b.ph) * 2, z);
      const dir = new Vector3(-Math.sin(ang), 0, Math.cos(ang)).multiplyScalar(b.flock ? 1 : -1);
      birdQ.setFromAxisAngle(birdUp, Math.atan2(dir.x, dir.z));
      dummy.quaternion.copy(birdQ);
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(t * 6 * b.sp + b.ph));
      dummy.scale.set(1.3, flap * 1.3, 1.3);
      dummy.updateMatrix();
      birds.setMatrixAt(i, dummy.matrix);
    });
    birds.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MOTES; i++) {
      const bx = moteBase[i * 4], by = moteBase[i * 4 + 1], bz = moteBase[i * 4 + 2], ph = moteBase[i * 4 + 3];
      motePos[i * 3] = bx + Math.sin(t * 0.3 + ph) * 3;
      motePos[i * 3 + 1] = by + Math.sin(t * 0.21 + ph * 2) * 2;
      motePos[i * 3 + 2] = bz + Math.cos(t * 0.25 + ph) * 3;
    }
    moteGeo.attributes.position.needsUpdate = true;
    frameCamera(now);
  }
  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    // téléphone au repos : 30 images par seconde suffisent pour la dérive lente
    if (mobile && !move && !focusMove && introP === null && frameNo++ % 2) return;
    animate(now);
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }
  const onVisibility = () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (running && !paused && !raf) { last = 0; raf = requestAnimationFrame(loop); }
  };
  document.addEventListener('visibilitychange', onVisibility);

  resize();
  Object.assign(base, shot(current));
  frameCamera(performance.now());
  if (!mobile) renderer.shadowMap.needsUpdate = true;

  const ready = (async () => {
    try { await renderer.compileAsync(scene, camera); } catch { /* compilation au premier rendu */ }
  })();

  const city: City = {
    camera, scene, renderer, ready,
    start() {
      if (running) return;
      running = true;
      if (!paused && !document.hidden) raf = requestAnimationFrame(loop);
    },
    jump(id) { current = id; move = null; },
    goTo(id, ms = 1500) {
      if (id === current && !move) return;
      const from: Shot = { pos: base.pos.clone(), look: base.look.clone() };
      current = id;
      move = { from, to: id, t0: performance.now(), ms };
    },
    setFocus(fx, fy, ms = 0) {
      if (!ms) { focus = { x: fx, y: fy }; focusMove = null; return; }
      focusMove = { fx: focus.x, fy: focus.y, tx: fx, ty: fy, t0: performance.now(), ms };
    },
    intro(id, p) {
      current = id;
      introP = p >= 1 ? null : clamp(p);
    },
    setPaused(on) {
      paused = on;
      if (on) { cancelAnimationFrame(raf); raf = 0; }
      else if (running && !raf && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); }
    },
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      running = false;
      document.removeEventListener('visibilitychange', onVisibility);
      disposables.forEach((d) => d?.dispose?.());
      composer?.dispose?.();
      renderer.dispose();
    },
  };
  return city;
}
