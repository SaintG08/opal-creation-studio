// The studio's mark as a real 3D object: the faceted stone ring of the logo, its opal interior and
// its crystal points. Loaded after the page is idle; the SVG logo stays visible until the first frame
// is drawn, and remains if WebGL is unavailable. Paused off screen and in hidden tabs.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, TorusGeometry, CircleGeometry, CylinderGeometry,
  ConeGeometry, MeshStandardMaterial, MeshPhysicalMaterial, ShaderMaterial, HemisphereLight,
  DirectionalLight, PMREMGenerator, Color, SRGBColorSpace, ACESFilmicToneMapping, PlaneGeometry,
  MeshBasicMaterial, CanvasTexture, AdditiveBlending, DoubleSide,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

type Opts = { canvas: HTMLCanvasElement; host: HTMLElement; reduce: boolean };

// deterministic noise so the stone always has the same facets
function rand(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

export function mountGeode({ canvas, host, reduce }: Opts) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch { return null; }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  (scene as any).environmentIntensity = 0.55;

  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 6.2);

  // light from the top left, a cool fill from below: the facets read in three tones, like the logo's stone
  scene.add(new HemisphereLight(0xffffff, 0x9aa3b5, 0.75));
  const key = new DirectionalLight(0xffffff, 2.1);
  key.position.set(-2.5, 3, 4);
  scene.add(key);
  const fill = new DirectionalLight(0xc9d6f2, 0.55);
  fill.position.set(2.5, -2, 2);
  scene.add(fill);

  const geode = new Group();
  scene.add(geode);

  // 1. the stone ring: a ten-sided torus, flat-shaded, each vertex nudged so the facets read as cut rock
  const ringGeo = new TorusGeometry(1.12, 0.34, 6, 10);
  const r = rand(7);
  const pos = ringGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + (r() - 0.5) * 0.09;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * (1 + (r() - 0.5) * 0.25));
  }
  ringGeo.computeVertexNormals();
  const stone = new MeshStandardMaterial({ color: 0xd9dde5, roughness: 0.52, metalness: 0.06, flatShading: true });
  const ring = new Mesh(ringGeo, stone);
  ring.rotation.z = Math.PI / 10;
  geode.add(ring);

  // 2. the back of the cavity: a slowly moving play of colour in the five pastels of the logo
  const opal = new ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform float t;
      vec3 lav = vec3(0.79,0.72,0.95); vec3 pink = vec3(0.95,0.73,0.85); vec3 sky = vec3(0.66,0.87,0.94);
      vec3 mint = vec3(0.71,0.92,0.81); vec3 butter = vec3(0.96,0.87,0.57);
      float wave(vec2 p, float s){ return 0.5 + 0.5*sin(p.x*s + t*0.35) * cos(p.y*(s*0.8) - t*0.27); }
      void main(){
        vec2 p = vUv*2.0-1.0;
        float a = wave(p+vec2(0.3,0.1), 2.4), b = wave(p.yx-vec2(0.2), 3.1), c = wave(p*1.3, 1.7);
        vec3 col = mix(mix(lav, pink, a), mix(sky, mint, b), c);
        col = mix(col, butter, smoothstep(0.55, 1.0, a*b) * 0.55);
        col += 0.08 * smoothstep(0.2, -0.9, p.y);        // light falls from above
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const back = new Mesh(new CircleGeometry(1.02, 10), opal);
  back.position.z = -0.18;
  back.rotation.z = Math.PI / 10;
  geode.add(back);

  // 3. the crystal points: hexagonal prisms with a cut tip, iridescent like the logo's quartz
  // one pastel per crystal (lavender, sky, pink, mint), all with the same thin-film iridescence
  const crystalOf = (c: number) => new MeshPhysicalMaterial({
    color: c, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08,
    iridescence: 1, iridescenceIOR: 1.4, iridescenceThicknessRange: [220, 680],
    transparent: true, opacity: 0.92, flatShading: true,
  });
  const tints = [0xd3c3f4, 0xa9ddf0, 0xf3b9d8, 0xbdebd3, 0xd8c2f2, 0xa8d8f0].map(crystalOf);
  const points: [number, number, number, number, number][] = [
    // x, base y, height, radius, lean
    [-0.52, -0.78, 1.0, 0.13, 0.08], [-0.3, -0.8, 0.62, 0.09, -0.05], [0.02, -0.82, 0.48, 0.08, 0.18],
    [0.36, -0.8, 1.12, 0.14, -0.06], [0.6, -0.76, 0.66, 0.1, -0.2], [-0.72, -0.62, 0.44, 0.07, 0.3],
  ];
  const crystals = new Group();
  for (const [n, [x, y, h, rad, lean]] of points.entries()) {
    const g = new Group();
    const mat = tints[n % tints.length];
    const body = new Mesh(new CylinderGeometry(rad, rad * 1.05, h, 6), mat);
    body.position.y = h / 2;
    const tip = new Mesh(new ConeGeometry(rad, rad * 2.2, 6), mat);
    tip.position.y = h + rad * 1.1;
    g.add(body, tip);
    g.position.set(x, y, 0.02);
    g.rotation.z = lean;
    g.rotation.y = x * 2;
    crystals.add(g);
  }
  geode.add(crystals);

  // 4. a soft mound at the foot of the crystals (mint and pink, as in the logo)
  const mound = new Mesh(new CircleGeometry(0.98, 10, Math.PI * 1.08, Math.PI * 0.84),
    new MeshStandardMaterial({ color: 0xcff2e0, roughness: 0.9 }));
  mound.position.z = -0.05;
  geode.add(mound);

  // 5. two four-point sparkles
  const star = document.createElement('canvas');
  star.width = star.height = 64;
  const sx = star.getContext('2d')!;
  const grad = sx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  sx.fillStyle = grad;
  sx.beginPath(); sx.moveTo(32, 0); sx.quadraticCurveTo(36, 28, 64, 32); sx.quadraticCurveTo(36, 36, 32, 64);
  sx.quadraticCurveTo(28, 36, 0, 32); sx.quadraticCurveTo(28, 28, 32, 0); sx.fill();
  const starMat = new MeshBasicMaterial({ map: new CanvasTexture(star), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const sparkles = [[-0.12, 0.42, 0.26], [0.42, 0.62, 0.15]].map(([x, y, s]) => {
    const m = new Mesh(new PlaneGeometry(s, s), starMat);
    m.position.set(x, y, 0.1);
    geode.add(m);
    return m;
  });

  geode.rotation.set(0.12, -0.28, 0);

  // ---- sizing, pointer, scroll, visibility
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();
  const ro = new ResizeObserver(size);
  ro.observe(canvas);

  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches && !reduce;
  let mx = 0, my = 0, tx = 0, ty = 0;
  const onMove = (e: PointerEvent) => { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; };
  if (finePointer) addEventListener('pointermove', onMove, { passive: true });

  let visible = true, raf = 0, last = performance.now(), time = 0, first = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { rootMargin: '80px' });
  io.observe(host);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!reduce) time += dt;
    // scroll: as the hero leaves, the stone turns to show its facets and steps back
    const rect = host.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height)));
    mx += (tx - mx) * 0.06; my += (ty - my) * 0.06;
    geode.rotation.y = -0.28 + Math.sin(time * 0.35) * 0.18 + mx * 0.35 + s * 0.9;
    geode.rotation.x = 0.12 + Math.sin(time * 0.27) * 0.05 + my * 0.2 + s * 0.35;
    geode.position.y = Math.sin(time * 0.6) * 0.03;
    opal.uniforms.t.value = time;
    sparkles.forEach((m, i) => { const k = 0.75 + 0.25 * Math.sin(time * 1.6 + i * 2.1); m.scale.setScalar(k); });
    renderer.render(scene, camera);
    if (first) { first = false; host.classList.add('is-3d'); }
  }
  function loop() {
    cancelAnimationFrame(raf);
    const tick = (now: number) => {
      if (!visible || document.hidden) return;
      frame(now);
      if (!reduce) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  loop();
  if (reduce) addEventListener('scroll', () => requestAnimationFrame(frame), { passive: true });
  return { destroy() { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); removeEventListener('pointermove', onMove); renderer.dispose(); } };
}
