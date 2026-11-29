// A field of iridescent crystals behind the whole home page (one fixed canvas, one draw call).
// The camera travels down through the field as the page scrolls, so near crystals pass faster than
// far ones: real depth, not a CSS trick. Leans with the pointer on computers. Paused in hidden tabs;
// fewer crystals and a lower resolution on phones; a single still frame under reduced motion.
import {
  WebGLRenderer, Scene, PerspectiveCamera, InstancedMesh, MeshPhysicalMaterial, CylinderGeometry,
  ConeGeometry, Object3D, Color, HemisphereLight, DirectionalLight, PMREMGenerator, SRGBColorSpace,
  ACESFilmicToneMapping, Points, BufferGeometry, Float32BufferAttribute, PointsMaterial, CanvasTexture,
  AdditiveBlending, Vector3, Quaternion,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function rand(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

// a quartz point terminated at both ends: a hexagonal prism with a cut cone on each side
function crystalGeometry() {
  const body = new CylinderGeometry(0.22, 0.22, 1, 6);
  const top = new ConeGeometry(0.22, 0.42, 6); top.translate(0, 0.71, 0);
  const bottom = new ConeGeometry(0.22, 0.3, 6); bottom.rotateX(Math.PI); bottom.translate(0, -0.65, 0);
  const g = mergeGeometries([body.toNonIndexed(), top.toNonIndexed(), bottom.toNonIndexed()])!;
  g.computeVertexNormals();
  return g;
}

export function mountCrystals(canvas: HTMLCanvasElement, reduce: boolean) {
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch { return null; }
  const phone = matchMedia('(max-width: 760px)').matches;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  (scene as any).environmentIntensity = 0.5;
  scene.add(new HemisphereLight(0xffffff, 0xb9a9e8, 0.9));
  const key = new DirectionalLight(0xffffff, 1.8); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new DirectionalLight(0xf3b9d8, 1.1); rim.position.set(4, -2, -3); scene.add(rim);

  const camera = new PerspectiveCamera(38, 1, 0.1, 80);

  // ---- the crystals: placed in a tall column, kept to the sides so the reading column stays clear
  const COUNT = phone ? 22 : 54;
  const DEPTH = 46; // world units the camera travels from top to bottom of the page
  // the logo's pastels, a step more saturated so they hold their colour under the lights
  const palette = ['#b49cf0', '#f09cc8', '#8ccfee', '#98e2bd', '#f2d670', '#c9a8f4', '#86b9f0', '#f4add0'].map((c) => new Color(c));
  const mat = new MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.14, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06,
    iridescence: 1, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 760], flatShading: true,
    sheen: 0.4, sheenColor: new Color('#ffffff'),
  });
  const mesh = new InstancedMesh(crystalGeometry(), mat, COUNT);
  const r = rand(11);
  type C = { p: Vector3; axis: Vector3; spin: number; s: number; phase: number; q: Quaternion };
  const items: C[] = [];
  const k = Math.min(1, innerWidth / innerHeight / 1.6); // narrow screens: bring the side bands in
  for (let i = 0; i < COUNT; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -2 - r() * 9;                       // depth: 2 to 11 units behind the page plane
    const spread = 1.8 + (-z) * 0.25;             // stays inside the visible width at every depth
    const x = side * (spread + r() * 3.2) * k;
    const y = 2 - (i / COUNT) * DEPTH - r() * 2;
    const s = (phone ? 0.75 : 1) * (0.55 + r() * 1.15) * (z > -5 ? 1.1 : 1);
    const axis = new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    const q = new Quaternion().setFromAxisAngle(new Vector3(r(), r(), r()).normalize(), r() * Math.PI * 2);
    items.push({ p: new Vector3(x, y, z), axis, spin: (0.08 + r() * 0.22) * (r() > 0.5 ? 1 : -1), s, phase: r() * 6.28, q });
    mesh.setColorAt(i, palette[i % palette.length]);
  }
  mesh.instanceColor!.needsUpdate = true;
  scene.add(mesh);

  // ---- sparkles: small four-point stars, additive, slowly twinkling as a group
  const star = document.createElement('canvas'); star.width = star.height = 64;
  const sx = star.getContext('2d')!;
  const grad = sx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.6)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  sx.fillStyle = grad;
  sx.beginPath(); sx.moveTo(32, 0); sx.quadraticCurveTo(35, 29, 64, 32); sx.quadraticCurveTo(35, 35, 32, 64);
  sx.quadraticCurveTo(29, 35, 0, 32); sx.quadraticCurveTo(29, 29, 32, 0); sx.fill();
  const SP = phone ? 60 : 150;
  const sp = new Float32Array(SP * 3);
  for (let i = 0; i < SP; i++) { sp[i * 3] = (r() - 0.5) * 22; sp[i * 3 + 1] = 3 - r() * (DEPTH + 6); sp[i * 3 + 2] = -1 - r() * 10; }
  const spGeo = new BufferGeometry(); spGeo.setAttribute('position', new Float32BufferAttribute(sp, 3));
  const spMat = new PointsMaterial({ size: phone ? 0.22 : 0.26, map: new CanvasTexture(star), transparent: true, depthWrite: false, blending: AdditiveBlending, color: 0xffffff, opacity: 0.9 });
  scene.add(new Points(spGeo, spMat));

  // ---- sizing
  const size = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.25 : 1.6));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  size();
  addEventListener('resize', size);

  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches && !reduce;
  let tx = 0, ty = 0, mx = 0, my = 0;
  if (fine) addEventListener('pointermove', (e) => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; }, { passive: true });

  const dummy = new Object3D();
  const tmp = new Quaternion();
  let time = 0, last = performance.now(), camY = 0, raf = 0, first = true;
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!reduce) time += dt;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const target = -(scrollY / max) * DEPTH;
    camY += (target - camY) * (reduce ? 1 : 0.08);
    mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
    camera.position.set(mx * 1.2, camY - my * 0.6, 6);
    camera.lookAt(mx * 0.4, camY, 0);
    for (let i = 0; i < COUNT; i++) {
      const c = items[i];
      tmp.setFromAxisAngle(c.axis, time * c.spin);
      dummy.quaternion.copy(c.q).multiply(tmp);
      dummy.position.set(c.p.x, c.p.y + Math.sin(time * 0.6 + c.phase) * 0.18, c.p.z);
      dummy.scale.setScalar(c.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    spMat.opacity = 0.65 + 0.3 * Math.sin(time * 1.3);
    renderer.render(scene, camera);
    if (first) { first = false; canvas.classList.add('is-on'); }
  }
  const loop = (now: number) => { if (document.hidden) return; frame(now); raf = requestAnimationFrame(loop); };
  if (reduce) {
    frame(performance.now());
    addEventListener('scroll', () => requestAnimationFrame(frame), { passive: true });
  } else {
    raf = requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); } });
  }
  return { destroy() { cancelAnimationFrame(raf); renderer.dispose(); } };
}
