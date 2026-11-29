// Diamant: 3D layer of the first screen, in the client's colours (read from the CSS variables).
// Loaded only after the page is shown (browser idle), only with WebGL, never in light mode.
// It adapts by itself: smaller render, then stop (the photo stays) if the device struggles;
// pause when off screen or in a hidden tab; 30 images per second when nobody moves.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, AmbientLight, DirectionalLight, PointLight, PMREMGenerator,
  InstancedMesh, Object3D, OctahedronGeometry, IcosahedronGeometry, MeshPhysicalMaterial, BufferGeometry,
  BufferAttribute, Points, PointsMaterial, ACESFilmicToneMapping, SRGBColorSpace, Clock, AdditiveBlending,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

type Kind = 'shards' | 'orbs' | 'waves';

const css = (name: string, fallback: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return /^#|^rgb/.test(v) ? v : fallback;
};

function webgl() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export function start(canvas: HTMLCanvasElement) {
  const host = canvas.closest('.hero') as HTMLElement | null;
  if (!host || !webgl()) return;
  const kind = (canvas.dataset.scene as Kind) || 'shards';
  const layout = canvas.dataset.layout || 'split';
  const small = innerWidth < 760;
  let maxRatio = small ? 1.3 : 1.6;

  const renderer = new WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, maxRatio));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;

  const accent = new Color(css('--accent', '#b35730'));
  const accent2 = new Color(css('--accent-2', '#a14d29'));
  const light = new Color('#ffffff');
  const palette = [accent, accent2, accent.clone().lerp(light, 0.55), light.clone().lerp(accent2, 0.15)];

  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0, 10);
  scene.add(new AmbientLight(0xffffff, 0.5));
  const sun = new DirectionalLight(0xffffff, 1.4);
  sun.position.set(3, 5, 6);
  const glow = new PointLight(accent.getHex(), 30, 25);
  glow.position.set(-3, 1, 5);
  scene.add(sun, glow);

  // objects stay away from the text: on the right for split / full-width layouts, on the sides when centred
  const spot = () => {
    const side = layout === 'center' ? (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.45) : -0.15 + Math.random() * 1.15;
    return { x: side * 6.5, y: (Math.random() * 2 - 1) * 3.2, z: -Math.random() * 4 };
  };

  const dummy = new Object3D();
  let update: (t: number, px: number, py: number) => void;

  if (kind === 'waves') {
    // a field of dots rising and falling like a gentle swell
    const cols = small ? 70 : 110, rows = small ? 34 : 46;
    const pos = new Float32Array(cols * rows * 3);
    const colors = new Float32Array(cols * rows * 3);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const k = (i * rows + j) * 3;
      pos[k] = (i / cols - 0.5) * 22; pos[k + 1] = 0; pos[k + 2] = (j / rows - 0.5) * 12;
      const c = accent.clone().lerp(accent2, j / rows);
      colors[k] = c.r; colors[k + 1] = c.g; colors[k + 2] = c.b;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('color', new BufferAttribute(colors, 3));
    const dots = new Points(geo, new PointsMaterial({ size: small ? 0.07 : 0.06, vertexColors: true, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
    dots.rotation.x = 0.9;
    dots.position.set(layout === 'center' ? 0 : 2, -1.6, -2);
    scene.add(dots);
    const attr = geo.getAttribute('position') as BufferAttribute;
    update = (t, px, py) => {
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const k = (i * rows + j) * 3;
        const x = pos[k], z = pos[k + 2];
        pos[k + 1] = Math.sin(x * 0.45 + t * 0.9) * 0.45 + Math.cos(z * 0.6 + t * 0.7) * 0.35;
      }
      attr.needsUpdate = true;
      dots.rotation.z = px * 0.08;
      dots.rotation.x = 0.9 + py * 0.05;
    };
  } else {
    // faceted shards or glossy orbs, floating slowly, each tinted with the client's colours
    scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    const count = small ? 9 : 16;
    const geo = kind === 'orbs' ? new IcosahedronGeometry(0.5, 4) : new OctahedronGeometry(0.55, 0);
    const mat = new MeshPhysicalMaterial({
      metalness: kind === 'orbs' ? 0.1 : 0.35, roughness: kind === 'orbs' ? 0.18 : 0.12, clearcoat: 1, clearcoatRoughness: 0.08,
      flatShading: kind === 'shards', envMapIntensity: 1.3, iridescence: kind === 'shards' ? 0.6 : 0.25,
    });
    const mesh = new InstancedMesh(geo, mat, count);
    const items = Array.from({ length: count }, (_, i) => ({
      ...spot(), s: 0.45 + Math.random() * (kind === 'orbs' ? 0.9 : 0.8), spin: 0.2 + Math.random() * 0.6, phase: Math.random() * 6.28, color: palette[i % palette.length],
    }));
    items.forEach((it, i) => mesh.setColorAt(i, it.color));
    scene.add(mesh);
    update = (t, px, py) => {
      items.forEach((it, i) => {
        dummy.position.set(it.x + px * 0.4 * (1 + it.z * -0.1), it.y + Math.sin(t * 0.6 + it.phase) * 0.35 - py * 0.3, it.z);
        dummy.rotation.set(t * it.spin * 0.6 + it.phase, t * it.spin, 0);
        dummy.scale.setScalar(it.s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
  }

  // pointer parallax (eased)
  let px = 0, py = 0, tx = 0, ty = 0, lastMove = performance.now();
  const onPointer = (e: PointerEvent) => { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; lastMove = performance.now(); };
  addEventListener('pointermove', onPointer, { passive: true });

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w / h < 0.9 ? 13 : 10;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let visible = true, stopped = false, raf = 0, first = true, skip = 0;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); });
  io.observe(host);
  const onVisibility = () => { if (!document.hidden) loop(); };
  document.addEventListener('visibilitychange', onVisibility);

  // frame budget: too slow → smaller render; still too slow → stop and fade out (the page stays as it is)
  let frames = 0, spent = 0, prev = 0, step = 0;
  const budget = (now: number) => {
    if (prev) { spent += now - prev; frames++; }
    prev = now;
    if (frames < 50) return;
    const avg = spent / frames;
    frames = 0; spent = 0;
    if (avg > 28) {
      if (step === 0 && maxRatio > 1) { maxRatio = 1; renderer.setPixelRatio(1); resize(); step = 1; }
      else stop();
    }
  };
  function stop() {
    if (stopped) return;
    stopped = true;
    host!.classList.remove('scene-ready');
    try { sessionStorage.setItem('ocs-lite', '1'); } catch { /* private mode */ }
    setTimeout(cleanup, 1200);
  }

  const clock = new Clock();
  function loop(now = performance.now()) {
    cancelAnimationFrame(raf);
    if (!visible || stopped || document.hidden) { prev = 0; return; }
    raf = requestAnimationFrame(loop);
    if (now - lastMove > 4000 && (++skip % 2)) return; // idle: 30 images per second
    budget(now);
    const t = clock.getElapsedTime();
    px += (tx - px) * 0.05; py += (ty - py) * 0.05;
    update(t, px, py);
    renderer.render(scene, camera);
    if (first) { first = false; host!.classList.add('scene-ready'); }
  }
  loop();

  function cleanup() {
    cancelAnimationFrame(raf);
    io.disconnect(); ro.disconnect();
    removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', onVisibility);
    renderer.dispose();
  }
}
