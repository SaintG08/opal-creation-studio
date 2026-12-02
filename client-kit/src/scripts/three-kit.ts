// The part of three.js the client sites use: the Diamant 3D layer (scene.ts, with RoomEnvironment)
// and the mist intro (shared/mist-intro.ts, which imports the whole namespace on demand).
// The kit maps the bare "three" import here (client-kit/astro.config.mjs), so the build only keeps
// these classes instead of the whole library. tests/completeness.test.ts checks that every
// name these files use is listed below: add a name here when they start using a new one.
export {
  // shared by the 3D layer and the mist
  WebGLRenderer, Scene, PerspectiveCamera, Color, BufferGeometry, BufferAttribute, Points, SRGBColorSpace, Mesh,
  // 3D layer (scene.ts)
  AmbientLight, DirectionalLight, PointLight, PMREMGenerator, InstancedMesh, Object3D, OctahedronGeometry,
  IcosahedronGeometry, MeshPhysicalMaterial, PointsMaterial, ACESFilmicToneMapping, Clock, AdditiveBlending,
  // RoomEnvironment (three/examples/jsm/environments)
  BackSide, BoxGeometry, MeshBasicMaterial, MeshStandardMaterial,
  // mist intro (shared/mist-intro.ts)
  CanvasTexture, DoubleSide, Group, LinearFilter, PlaneGeometry, ShaderMaterial, Vector3,
} from 'three-full';
