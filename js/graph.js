import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { categories, items, extraLinks } from './data.js';

const RED = 0xee0a2f;
const STAR = 0x9fb8ff;

const SKY_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

const HASH = /* glsl */`
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 19.19)); }`;

// The clouds are by far the costliest part, and they drift slowly, so they are drawn small and only a few times a second.
const NEBULA_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
${HASH}
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<6;i++){ v += a*noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }

// ridged noise: thin bright filaments, like gas pulled into strands
float ridged(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<5;i++){ v += a * (1.0 - abs(noise(p) * 2.0 - 1.0)); p = p * 2.1 + 3.3; a *= 0.5; } return v; }

void main(){
  vec2 uv = vUv;
  float t = uTime;
  vec2 p = vec2(uv.x * uAspect, uv.y) + vec2(t * 0.0022, -t * 0.0012);
  // nebula: domain-warped clouds along a slanted band, cut by a darker dust lane
  vec2 q = p * 1.35;
  vec2 w = vec2(fbm(q + t * 0.006), fbm(q + vec2(5.2, 1.3) - t * 0.005));
  float n1 = fbm(q + 1.6 * w);
  float n2 = fbm(q * 2.1 - 1.2 * w + 8.0);
  float lane = smoothstep(0.42, 0.72, fbm(q * 3.2 + w * 2.0 + 3.0));
  float band = 0.35 + 0.65 * smoothstep(0.0, 0.9, 1.0 - abs(uv.y - 0.58 + (uv.x - 0.5) * 0.45) * 1.7);
  vec3 neb = vec3(0.14, 0.26, 0.62) * smoothstep(0.3, 0.9, n1)
           + vec3(0.42, 0.18, 0.62) * smoothstep(0.4, 0.95, n2) * 0.85
           + vec3(0.85, 0.3, 0.45) * smoothstep(0.55, 1.0, n1 * n2 * 1.9) * 0.6
           + vec3(0.12, 0.42, 0.5) * smoothstep(0.5, 1.0, n2 * (1.0 - n1) * 2.2) * 0.45;
  // fine filaments threaded through the brighter clouds
  float fil = pow(ridged(q * 2.6 + w * 1.4 + 11.0), 3.0);
  neb += vec3(0.5, 0.62, 1.0) * fil * smoothstep(0.3, 0.8, n1) * 0.75
       + vec3(0.9, 0.42, 0.62) * pow(ridged(q * 4.3 - w + 4.0), 5.0) * smoothstep(0.4, 0.9, n2) * 0.45;
  // small dark knots of dust
  neb *= 1.0 - smoothstep(0.62, 0.82, fbm(q * 6.0 + w * 3.0 + 17.0)) * 0.3;
  neb *= band * (1.0 - lane * 0.75);
  gl_FragColor = vec4(neb, lane);
}`;

// Deep space, made from scratch: drifting nebula clouds with a dust lane, far galaxies, and stars of three depths.
// The pointer is a soft light that warms the gas and wakes the stars near it; a click sends out a pulse of light.
const SKY_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
uniform float uRich;    // how much of the nebula and galaxies show: full behind the name, thinner later
uniform float uIn;      // fade-in on load
uniform vec2 uPar;
uniform vec2 uMouse;    // pointer in uv
uniform float uMouseOn;
uniform sampler2D uNebula;
uniform vec3 uRip;      // pulse: uv x, uv y, start time

${HASH}
// a layer of point stars: density by cell probability, warm or cool, each twinkling at its own pace
vec3 starLayer(vec2 p, float scale, float keep, float t){
  vec2 g = p * scale, id = floor(g), f = fract(g) - 0.5;
  float h = hash(id);
  if (h < keep) return vec3(0.0);
  vec2 o = hash2(id + 3.1) - 0.5;
  float d = length(f - o * 0.75);
  float m = (h - keep) / (1.0 - keep);
  float tw = 0.88 + 0.12 * sin(t * (0.12 + h * 0.45) + h * 50.0);
  vec3 tint = mix(vec3(0.75, 0.84, 1.0), vec3(1.0, 0.86, 0.7), step(0.7, hash(id + 9.3)));
  return tint * smoothstep(0.08, 0.0, d) * (0.35 + m * 1.4) * tw;
}

// a few bright stars with soft diffraction spikes
vec3 brightStars(vec2 p, float t){
  vec2 g = p * 5.0, id = floor(g), f = fract(g) - 0.5;
  if (hash(id + 41.0) > 0.11) return vec3(0.0);
  vec2 d = f - (hash2(id + 7.0) - 0.5) * 0.6;
  float r = length(d);
  float core = exp(-r * 70.0) * 1.6 + exp(-r * 18.0) * 0.18;
  float spikes = (exp(-abs(d.x) * 260.0) * exp(-abs(d.y) * 9.0) + exp(-abs(d.y) * 260.0) * exp(-abs(d.x) * 9.0)) * 0.55;
  float tw = 0.94 + 0.06 * sin(t * 0.2 + hash(id) * 30.0);
  vec3 tint = mix(vec3(0.8, 0.88, 1.0), vec3(1.0, 0.9, 0.78), hash(id + 2.0));
  return tint * (core + spikes) * tw;
}

// far galaxies: tiny tilted ellipses with a bright core, scattered sparsely
vec3 galaxies(vec2 p){
  vec2 g = p * 9.0, id = floor(g), f = fract(g) - 0.5;
  float h = hash(id + 77.0);
  if (h > 0.32) return vec3(0.0);
  vec2 d = f - (hash2(id + 5.0) - 0.5) * 0.5;
  float a = hash(id + 13.0) * 3.1416;
  d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
  float flat_ = 0.25 + hash(id + 29.0) * 0.6;
  float size = 0.018 + hash(id + 31.0) * 0.04;
  float r = length(d / vec2(1.0, flat_)) / size;
  float lum = exp(-r * r * 1.6) * 0.5 + exp(-r * 6.0) * 0.7;
  vec3 tint = mix(vec3(1.0, 0.78, 0.55), vec3(0.62, 0.72, 1.0), hash(id + 3.0));
  return tint * lum * (0.6 + h * 3.0);
}

void main(){
  vec2 uv = vUv;
  float t = uTime;
  vec2 drift = vec2(t * 0.0022, -t * 0.0012);
  vec2 p = vec2(uv.x * uAspect, uv.y) + drift + uPar * 0.012;

  vec3 col = mix(vec3(0.02, 0.025, 0.07), vec3(0.045, 0.055, 0.13), uv.y);

  // clouds come from the small texture baked by NEBULA_FRAG; alpha holds the dust lane
  vec4 cloud = texture2D(uNebula, uv + uPar * vec2(0.012 / uAspect, 0.012));
  vec3 neb = cloud.rgb;
  float lane = cloud.a;

  // the pointer is a soft light in the gas
  vec2 dm = (uv - uMouse) * vec2(uAspect, 1.0);
  float glow = exp(-dot(dm, dm) * 9.0) * uMouseOn;
  col += neb * 1.35 * (0.45 + 0.55 * uRich) * (1.0 + glow * 1.6);
  col += vec3(0.05, 0.07, 0.16) * glow * 0.6;

  col += (galaxies(p + 2.0) + galaxies(p * 1.9 + 5.3) * 0.45) * (0.25 + 0.75 * uRich) * (1.0 - lane * 0.6);

  vec3 st = starLayer(p, 300.0, 0.86, t) * 0.7
          + starLayer(p + 7.0, 140.0, 0.9, t * 1.2) * 0.9
          + starLayer(p + 13.0, 60.0, 0.93, t * 0.8) * 1.2
          + starLayer(p + 21.0, 620.0, 0.72, 0.0) * 0.28;   // a fine, still dust of very far stars
  st *= 1.0 - lane * 0.5;
  st *= 1.0 + glow * 1.8;
  col += st + brightStars(p + 0.5, t) * (0.5 + 0.5 * uRich);

  // a click sends a ring of light outward
  float rt = t - uRip.z;
  float rl = length((uv - uRip.xy) * vec2(uAspect, 1.0));
  float front = rl - rt * 0.42;
  col += vec3(0.5, 0.6, 1.0) * exp(-front * front * 900.0) * exp(-rt * 1.8) * step(0.0, rt) * 0.22;

  col *= uIn;
  gl_FragColor = vec4(pow(col, vec3(2.2)), 1.0);
  #include <colorspace_fragment>
}`;

function buildGraph() {
  const nodes = [];
  const byId = new Map();
  const add = (n) => { nodes.push(n); byId.set(n.id, n); return n; };

  add({ id: 'home', kind: 'home', title: 'Sanjith', result: 'IB Grade 11 · Singapore', cat: null,
    text: 'I’m Sanjith, an IB Grade 11 student in Singapore. Robotics competitions like WRO, NASA HERC and ARSSDC taught me how to design, test, improve and iterate. STEM is my biggest strength, and I’m still building my debate and real-world engineering skills. Everything in this graph connects back here.' });
  for (const [key, c] of Object.entries(categories)) add({ id: 'cat:' + key, kind: 'hub', title: c.label, cat: key });
  for (const it of items) add({ ...it });

  const edges = [];
  const link = (a, b, type) => edges.push({ a: byId.get(a), b: byId.get(b), type });
  for (const key of Object.keys(categories)) link('home', 'cat:' + key, 'hub');
  for (const it of items) link('cat:' + it.cat, it.id, 'cat');
  const timeline = items.filter((i) => typeof i.year === 'number').sort((x, y) => x.year - y.year);
  timeline.forEach((it, i) => { byId.get(it.id).tl = i; });
  for (let i = 1; i < timeline.length; i++) link(timeline[i - 1].id, timeline[i].id, 'time');
  for (const [a, b] of extraLinks) link(a, b, 'extra');

  for (const n of nodes) n.links = new Set();
  for (const e of edges) { e.a.links.add(e.b.id); e.b.links.add(e.a.id); }

  // the order the thoughts appear in: home, then each topic followed by its members
  let wi = 0;
  byId.get('home').wi = wi++;
  for (const key of Object.keys(categories)) {
    byId.get('cat:' + key).wi = wi++;
    for (const it of items) if (it.cat === key) byId.get(it.id).wi = wi++;
  }
  return { nodes, edges, byId, tlCount: timeline.length, timeline: timeline.map((it) => byId.get(it.id)) };
}

const REST = { hub: 8, cat: 4.6, time: 6, extra: 7 };
const STIFF = { hub: 0.06, cat: 0.08, time: 0.008, extra: 0.004 };

function radiusFor(n) {
  if (n.kind === 'home') return 1.7;
  if (n.kind === 'hub') return 0.95;
  if (n.kind === 'achievement') return n.award ? 0.9 : 0.72;
  return 0.58;
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x) => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

// The timeline's progress line, in CSS pixels. Must match .tl-line in styles.css.
export function lineGeometry(w, h) {
  const g = Math.min(56, Math.max(16, w * 0.04));
  return { x0: g, x1: w - g, y: h - Math.min(44, Math.max(30, h * 0.05)) };
}
export const tickAt = (i, n) => clamp01((i + 0.3) / n);

export function initGraph({ canvas, labelLayer, onSelect, reducedMotion }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let quality = Math.min(window.devicePixelRatio, 1.75);
  renderer.setPixelRatio(quality);
  renderer.transmissionResolutionScale = 0.6;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 900);
  scene.add(camera);

  // ---------- backdrop, glued to the camera ----------
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, depthWrite: false, toneMapped: false,
    uniforms: {
      uTime: { value: 0 }, uAspect: { value: 1 }, uRich: { value: 1 }, uIn: { value: 0 }, uPar: { value: new THREE.Vector2() },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) }, uMouseOn: { value: 0 }, uRip: { value: new THREE.Vector3(0.5, 0.5, -100) }, uNebula: { value: null },
    },
  });
  const nebTarget = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType, depthBuffer: false });
  const nebMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: NEBULA_FRAG, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    uniforms: { uTime: skyMat.uniforms.uTime, uAspect: skyMat.uniforms.uAspect },
  });
  const nebScene = new THREE.Scene();
  nebScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), nebMat));
  const nebCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  skyMat.uniforms.uNebula.value = nebTarget.texture;
  let nebFrame = 0;
  function bakeNebula() {
    renderer.setRenderTarget(nebTarget);
    renderer.render(nebScene, nebCam);
    renderer.setRenderTarget(null);
  }
  let skyIn = 0;
  const SKY_DIST = 600;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), skyMat);
  sky.position.z = -SKY_DIST;
  sky.renderOrder = -1;
  camera.add(sky);
  const par = new THREE.Vector2();
  const parGoal = new THREE.Vector2();
  const mouse = new THREE.Vector2(0.5, 0.5), mouseGoal = new THREE.Vector2(0.5, 0.5);
  let mouseOn = 0, mouseOnGoal = 0;
  window.addEventListener('pointermove', (e) => {
    parGoal.set(e.clientX / window.innerWidth * 2 - 1, -(e.clientY / window.innerHeight * 2 - 1));
    mouseGoal.set(e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight);
    if (e.pointerType === 'mouse') mouseOnGoal = 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { mouseOnGoal = 0; });
  const ripple = (x, y) => { if (!reducedMotion) skyMat.uniforms.uRip.value.set(x / window.innerWidth, 1 - y / window.innerHeight, skyMat.uniforms.uTime.value); };

  // ---------- a real 3D star field: it parallaxes when you orbit and brightens near the pointer ----------
  let starMat;
  {
    const N = 2200;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const r = 90 + Math.random() * 260;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
      c.setHSL(0.6 + (Math.random() - 0.5) * 0.12, 0.6, 0.75 + Math.random() * 0.25);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) seed[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    starMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      uniforms: { uMouse: { value: new THREE.Vector2() }, uOn: { value: 0 }, uAspect: { value: 1 }, uScale: { value: 400 }, uTime: { value: 0 } },
      vertexShader: `
        attribute vec3 aColor; attribute float aSeed;
        uniform vec2 uMouse; uniform float uOn, uAspect, uScale, uTime;
        varying vec3 vC; varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec4 cp = projectionMatrix * mv;
          vec2 ndc = cp.xy / cp.w;
          vec2 d = (ndc - uMouse) * vec2(uAspect, 1.0);
          float l = length(d);
          float near = exp(-l * l * 18.0) * uOn;
          gl_Position = cp;
          float tw = 0.88 + 0.12 * sin(uTime * (0.15 + aSeed * 0.45) + aSeed * 60.0);
          gl_PointSize = (0.7 + aSeed * 0.9) * uScale / -mv.z * (1.0 + near * 1.6);
          vC = aColor; vA = 0.85 * tw + near * 0.6;
        }`,
      fragmentShader: `
        varying vec3 vC; varying float vA;
        void main(){
          float r = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.1, r));
        }`,
    });
    scene.add(new THREE.Points(g, starMat));
  }

  // starlight from two sides so the planets get a lit edge and a cool rim
  scene.add(new THREE.HemisphereLight(0xb9c8ff, 0x0a0f24, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(14, 18, 10);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x6d8cff, 1.4);
  rim.position.set(-16, -6, -12);
  scene.add(rim);

  const { nodes, edges, byId, tlCount, timeline } = buildGraph();

  const sphereGeo = new THREE.SphereGeometry(1, 48, 32);
  const glass = (opts = {}) => new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.06, transmission: 1, thickness: 1.4, ior: 1.45,
    clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1, specularIntensity: 1, ...opts,
  });
  const matGlass = glass({ color: 0xdfe8ff, attenuationColor: new THREE.Color(0x8fa8ff), attenuationDistance: 2.6,
    emissive: new THREE.Color(0x24397a), emissiveIntensity: 0.6, iridescence: 0.45, iridescenceIOR: 1.3, iridescenceThicknessRange: [200, 500] });
  // Award glass: lower transmission so the red holds over the nebula.
  const matRed = glass({ color: RED, transmission: 0.35, roughness: 0.12, attenuationColor: new THREE.Color(RED), attenuationDistance: 0.5, thickness: 1.8 });
  const matHome = glass({ color: 0xffd6e0, emissive: new THREE.Color(0x6a2438), emissiveIntensity: 0.7, iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 620], thickness: 2.4,
    attenuationColor: new THREE.Color(0xf6c7d3), attenuationDistance: 4 });

  const coreLook = (n) => {
    if (n.award) return { color: RED, emissive: 0x5a0010 };
    if (n.kind === 'home') return { color: 0xf2a7b8, emissive: 0x5a2030 };
    if (n.kind === 'hub') return { color: 0x2a52be, emissive: 0x16306e };
    if (n.kind === 'achievement') return { color: 0x9fb8ff, emissive: 0x2a3c78 };
    return { color: 0xdfe6ff, emissive: 0x2a3050 };
  };

  const meshes = [];
  for (const n of nodes) {
    n.r = radiusFor(n);
    const shell = new THREE.Mesh(sphereGeo, n.kind === 'home' ? matHome : (n.award ? matRed : matGlass));
    const coreMat = new THREE.MeshStandardMaterial({ ...coreLook(n), emissiveIntensity: 2, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 1 });
    const core = new THREE.Mesh(sphereGeo, coreMat);
    core.scale.setScalar(n.kind === 'hub' ? 0.5 : n.kind === 'home' ? 0.34 : n.kind === 'achievement' ? 0.46 : 0.4);
    const group = new THREE.Group();
    group.add(shell); group.add(core);
    group.scale.setScalar(0.0001);
    shell.userData.node = n;
    n.group = group; n.coreMat = coreMat;
    n.pos = new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2);
    n.vel = new THREE.Vector3();
    n.tgt = new THREE.Vector3();
    n.rp = new THREE.Vector3();
    n.rv = new THREE.Vector3(); n.sv = 0; n.drag = null;
    n.born = 0.1;
    n.dim = 0; n.sc = 0; n.ts = 0; n.flash = 0; n.wasOn = false; n.hit = false;
    scene.add(group);
    meshes.push(shell);
  }
  byId.get('home').pos.set(0, 0, 0);
  // Seed: hubs on a ring, members clustered around their hub.
  const hubs = nodes.filter((n) => n.kind === 'hub');
  hubs.forEach((h, i) => {
    const y = 1 - (i + 0.5) / hubs.length * 2;
    const th = i * 2.39996;
    h.pos.set(Math.cos(th), y * 0.25, Math.sin(th)).multiplyScalar(2.4);
  });
  for (const n of nodes) {
    if (n.kind === 'home' || n.kind === 'hub') continue;
    const h = byId.get('cat:' + n.cat);
    n.pos.copy(h.pos).multiplyScalar(1.5).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.6));
  }

  for (const e of edges) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    e.base = e.type === 'time' ? 0.42 : e.type === 'extra' ? 0.16 : 0.32;
    const mat = new THREE.LineBasicMaterial({ color: e.type === 'time' ? 0x7fa2ff : STAR, transparent: true, opacity: 0, depthWrite: false });
    e.line = new THREE.Line(geo, mat);
    scene.add(e.line);
  }
  const simEdges = edges.filter((e) => REST[e.type]);

  // the thread: one line through every dated planet, in the order it happened
  const threadGeo = new THREE.BufferGeometry();
  const SEGS = 360;
  threadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEGS + 1) * 3), 3));
  // control points: the two loose ends plus one per dated planet; the ends ride on springs of their own
  const ctrl = Array.from({ length: tlCount + 2 }, () => new THREE.Vector3());
  const ends = [{ p: new THREE.Vector3(), v: new THREE.Vector3(), on: false }, { p: new THREE.Vector3(), v: new THREE.Vector3(), on: false }];
  // a smooth Catmull-Rom curve through the control points, so the thread bends instead of kinking
  function curveInto(pts, attr) {
    const n = pts.length - 1;
    for (let i = 0; i <= SEGS; i++) {
      const u = (i / SEGS) * n;
      const k = Math.min(n - 1, Math.floor(u)), t = u - k, t2 = t * t, t3 = t2 * t;
      const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(n, k + 2)];
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      attr.setXYZ(i, f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y), f(p0.z, p1.z, p2.z, p3.z));
    }
    attr.needsUpdate = true;
  }
  const thread = new THREE.Line(threadGeo, new THREE.LineBasicMaterial({ color: 0xeef2ff, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
  thread.renderOrder = 5;
  thread.frustumCulled = false;
  scene.add(thread);
  // the stem from a planet's place on the line up to where it is lifted
  const stemGeo = new THREE.BufferGeometry();
  stemGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const stem = new THREE.Line(stemGeo, new THREE.LineBasicMaterial({ color: 0xeef2ff, transparent: true, opacity: 0, depthWrite: false }));
  stem.frustumCulled = false;
  scene.add(stem);

  // a ring that ripples out when a planet appears
  const clock = new THREE.Clock();
  const ringGeo = new THREE.RingGeometry(0.94, 1, 96);
  const pops = Array.from({ length: 6 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.visible = false; scene.add(m);
    return { mesh: m, t0: -10, at: new THREE.Vector3(), size: 1 };
  });
  let popNext = 0;
  function pop(at, red, size = 1) {
    if (reducedMotion) return;
    const p = pops[popNext++ % pops.length];
    p.t0 = clock.elapsedTime; p.at.copy(at); p.size = size;
    p.mesh.material.color.set(red ? 0xff5a70 : 0xdfe8ff);
  }

  // ---------- labels ----------
  for (const n of nodes) {
    const el = document.createElement('div');
    el.className = `node-label k-${n.kind}${n.award ? ' is-award' : ''}${n.now ? ' is-now' : ''}`;
    el.textContent = n.title;
    if (n.kind === 'achievement' && n.year) {
      const y = document.createElement('span');
      y.className = 'node-year';
      y.textContent = n.when.replace(' · now', '').replace(/^Grade [^·]+· /, '');
      el.prepend(y);
    }
    labelLayer.appendChild(el);
    n.label = el;
  }

  // ---------- camera ----------
  const portrait = () => canvas.clientWidth / canvas.clientHeight < 0.8;
  const baseTarget = new THREE.Vector3(0, -2, 0);
  const camDist = () => (portrait() ? 116 : 57);
  const heroSph = new THREE.Spherical().setFromVector3(new THREE.Vector3(0, 16, 42));
  camera.position.setFromSphericalCoords(camDist(), heroSph.phi, heroSph.theta).add(baseTarget);
  camera.lookAt(baseTarget);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(baseTarget);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.rotateSpeed = 0.6;
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 0.35;
  controls.minPolarAngle = Math.PI * 0.15;
  controls.maxPolarAngle = Math.PI * 0.85;
  let lastDrag = -1e9;
  let dragging = false;
  controls.addEventListener('start', () => { dragging = true; lastDrag = performance.now(); });
  controls.addEventListener('end', () => { dragging = false; lastDrag = performance.now(); });
  if (window.matchMedia('(pointer: coarse)').matches) {
    // One finger scrolls the page; two fingers orbit.
    controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
    canvas.style.touchAction = 'pan-y';
  }

  // ---------- simulation ----------
  let alpha = 1;
  function tick() {
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        const dx = a.pos.x - b.pos.x, dy = a.pos.y - b.pos.y, dz = a.pos.z - b.pos.z;
        let d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 0.01) d2 = 0.01;
        const f = Math.min(9 / d2, 0.6) * alpha;
        const inv = 1 / Math.sqrt(d2);
        a.vel.x += dx * inv * f; a.vel.y += dy * inv * f; a.vel.z += dz * inv * f;
        b.vel.x -= dx * inv * f; b.vel.y -= dy * inv * f; b.vel.z -= dz * inv * f;
      }
    }
    for (const e of simEdges) {
      const dx = e.b.pos.x - e.a.pos.x, dy = e.b.pos.y - e.a.pos.y, dz = e.b.pos.z - e.a.pos.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
      const f = (d - REST[e.type]) * STIFF[e.type] * alpha / d;
      e.a.vel.x += dx * f; e.a.vel.y += dy * f; e.a.vel.z += dz * f;
      e.b.vel.x -= dx * f; e.b.vel.y -= dy * f; e.b.vel.z -= dz * f;
    }
    const ps = portrait() ? 0.66 : 1;
    for (const nd of nodes) {
      if (nd.drag) { nd.pos.copy(nd.drag).divideScalar(ps); nd.vel.set(0, 0, 0); continue; }
      if (nd.kind === 'home') { nd.vel.set(0, 0, 0); continue; }
      nd.vel.addScaledVector(nd.pos, -0.03 * alpha);
      nd.vel.y -= nd.pos.y * 0.04 * alpha;
      nd.vel.multiplyScalar(0.82);
      if (nd.vel.lengthSq() > 0.36) nd.vel.setLength(0.6);
      nd.pos.add(nd.vel);
    }
    alpha = Math.max(alpha * 0.993, 0.04);
  }
  // The web is hidden until you scroll to it, so let it settle first.
  for (let i = 0; i < 480; i++) tick();
  for (const n of nodes) n.rp.copy(n.pos);

  // ---------- scenes ----------
  // intro · welcome · web · index · thread · timeline · home
  const S = { name: 'intro', p: 0, textEls: [] };
  const webBorn = (n) => (S.name === 'web' ? clamp01(((S.p / 0.72) * nodes.length - n.wi) / 1.4) : 1);
  // thread phases: draw through the clusters, then pull taut along the bottom, then hand over to the HTML line
  const TH = { drawFrom: 0.04, drawTo: 0.5, pullFrom: 0.54, pullTo: 0.86, fadeFrom: 0.9 };
  const threadDraw = () => (S.name === 'thread' ? easeInOutCubic(clamp01((S.p - TH.drawFrom) / (TH.drawTo - TH.drawFrom))) : 1);
  const threadPull = () => (S.name === 'thread' ? easeInOutCubic(clamp01((S.p - TH.pullFrom) / (TH.pullTo - TH.pullFrom))) : 1);
  const activeTl = () => Math.min(tlCount - 1, Math.max(0, Math.ceil(S.p) - 1));

  // screen-anchored places along the bottom line, rebuilt every frame from the current camera
  const fwd = new THREE.Vector3();
  const slots = Array.from({ length: tlCount }, () => new THREE.Vector3());
  const lineA = new THREE.Vector3(), lineB = new THREE.Vector3(), lift = new THREE.Vector3();
  const anchor = { D: 50, unit: 0.1, bead: 0.3, liftR: 2 };
  function screenToWorld(sx, sy, D, out) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    out.set(sx / w * 2 - 1, -(sy / h * 2 - 1), 0.5).unproject(camera).sub(camera.position).normalize();
    return out.multiplyScalar(D / Math.max(0.2, out.dot(fwd))).add(camera.position);
  }
  function layoutAnchors() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    camera.updateMatrixWorld();
    camera.getWorldDirection(fwd);
    const D = camera.position.distanceTo(controls.target);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const unit = (2 * D * tanV) / h; // world units per CSS pixel at depth D
    const L = lineGeometry(w, h);
    screenToWorld(L.x0, L.y, D, lineA);
    screenToWorld(L.x1, L.y, D, lineB);
    timeline.forEach((n, i) => screenToWorld(L.x0 + tickAt(i, tlCount) * (L.x1 - L.x0), L.y, D, slots[i]));
    const desk = !portrait() && w > 900;
    screenToWorld(desk ? w * 0.7 : w * 0.5, desk ? h * 0.44 : h * 0.27, D, lift);
    anchor.D = D; anchor.unit = unit;
    anchor.bead = 6.5 * unit;
    anchor.liftR = (desk ? Math.min(w, h) * 0.1 : w * 0.13) * unit;
  }

  function computeTargets(time) {
    const ps = portrait() ? 0.66 : 1;
    const sc = S.name;
    const draw = threadDraw(), pull = threadPull();
    const act = sc === 'timeline' ? activeTl() : -1;
    const headF = draw * (tlCount - 1);
    for (const n of nodes) {
      const tg = n.tgt.copy(n.pos).multiplyScalar(ps);
      let ts = 1;
      if (sc === 'intro' || sc === 'welcome') {
        ts = 0;
      } else if (sc === 'web') {
        const b = webBorn(n);
        ts = b <= 0 ? 0 : reducedMotion ? 1 : easeOutBack(b);
        const on = b > 0;
        if (on && !n.wasOn) { n.flash = 1; pop(tg, !!n.award, n.kind === 'home' ? 2 : 1); }
        n.wasOn = on;
      } else if (sc === 'thread') {
        if (n.tl != null) {
          if (!n.hit && headF >= n.tl - 0.02 && draw > 0) { n.flash = 1; pop(n.rp, !!n.award, 0.8); }
          n.hit = headF >= n.tl - 0.02 && draw > 0;
          tg.lerp(slots[n.tl], pull);
          ts = THREE.MathUtils.lerp(1, anchor.bead / n.r, pull);
        } else ts = 1 - clamp01(S.p / TH.pullFrom) * 1.0;
      } else if (sc === 'timeline') {
        if (n.tl != null) {
          if (n.tl === act) { tg.copy(lift); ts = anchor.liftR / n.r; }
          else { tg.copy(slots[n.tl]); ts = (anchor.bead / n.r) * (n.tl < act ? 1 : 0.62); }
        } else ts = 0;
      }
      if (sc !== 'web') n.wasOn = sc !== 'intro' && sc !== 'welcome';
      if (sc !== 'thread') n.hit = sc === 'timeline';
      n.ts = Math.max(ts, 0);
    }
  }

  function edgeTarget(e, lit) {
    switch (S.name) {
      case 'intro': case 'welcome': return 0;
      case 'thread': return e.type === 'time' ? 0 : e.base * 0.8 * (1 - clamp01(S.p / 0.4));
      case 'timeline': return 0;
      default: {
        const born = S.name === 'web' ? Math.min(webBorn(e.a), webBorn(e.b)) : 1;
        const on = !lit || (lit.has(e.a.id) && lit.has(e.b.id));
        return (on ? (lit ? Math.min(1, e.base * 2.2) : e.base) : 0.04) * born;
      }
    }
  }

  // ---------- interaction ----------
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered = null;
  let selected = null;
  let catFocus = null;
  let downAt = null;
  const locked = () => S.name === 'thread' || S.name === 'timeline' || S.name === 'intro' || S.name === 'welcome';

  function litSet() {
    if (hovered) return new Set([hovered.id, ...hovered.links]);
    if (selected) return new Set([selected.id, ...selected.links]);
    if (catFocus) {
      const s = new Set(['home', 'cat:' + catFocus]);
      for (const nd of nodes) if (nd.cat === catFocus) s.add(nd.id);
      return s;
    }
    return null;
  }

  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(meshes, false).find((h) => h.object.userData.node.sc > 0.3 && h.object.userData.node.group.scale.x > 0.25);
    return hit ? hit.object.userData.node : null;
  }

  // grab a planet and pull it: its links stretch, the rest of the web follows, and it all settles when you let go
  let grab = null;
  const grabPlane = new THREE.Plane(), grabHit = new THREE.Vector3(), camDir = new THREE.Vector3();
  canvas.addEventListener('pointerdown', (ev) => {
    if (locked() || ev.button !== 0 || ev.pointerType === 'touch') return;
    const n = pick(ev);
    if (!n || n.kind === 'home') return;
    grab = n;
    controls.enabled = false;
    camera.getWorldDirection(camDir);
    grabPlane.setFromNormalAndCoplanarPoint(camDir, n.rp);
    n.drag = n.rp.clone();
    try { canvas.setPointerCapture(ev.pointerId); } catch {}
    canvas.style.cursor = 'grabbing';
  }, { capture: true });
  const release = () => {
    if (!grab) return;
    grab.drag = null; grab = null;
    alpha = Math.max(alpha, 0.25);
    canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointermove', (ev) => {
    if (grab) {
      const r = canvas.getBoundingClientRect();
      pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(pointer, camera);
      if (ray.ray.intersectPlane(grabPlane, grabHit)) grab.drag.copy(grabHit);
      alpha = Math.max(alpha, 0.3);
      return;
    }
    if (ev.pointerType === 'touch' || locked()) { if (hovered) hovered = null; canvas.style.cursor = ''; return; }
    const n = pick(ev);
    if (n !== hovered) { hovered = n; canvas.style.cursor = n ? 'pointer' : 'grab'; }
  });
  canvas.addEventListener('pointerleave', () => { hovered = null; });
  canvas.addEventListener('pointerdown', (ev) => { downAt = [ev.clientX, ev.clientY]; });
  canvas.addEventListener('pointerup', (ev) => {
    if (!downAt) return;
    const moved = Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]);
    downAt = null;
    if (moved > 6) return;
    const n = locked() ? null : pick(ev);
    if (!n) ripple(ev.clientX, ev.clientY);
    if (locked()) return;
    if (n && n.kind === 'hub') api.focusCategory(catFocus === n.cat ? null : n.cat);
    else if (n) api.select(n.id);
    else if (selected) api.select(null);
    else if (catFocus && S.name !== 'index') api.focusCategory(null);
  });

  // ---------- layout ----------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const nw = Math.round(Math.min(960, Math.max(480, w * 0.6)));
    nebTarget.setSize(nw, Math.max(1, Math.round(nw * h / w)));
    nebFrame = 0;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const vh = 2 * SKY_DIST * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    sky.scale.set(vh * camera.aspect, vh, 1);
    skyMat.uniforms.uAspect.value = camera.aspect;
    starMat.uniforms.uAspect.value = camera.aspect;
    starMat.uniforms.uScale.value = renderer.domElement.height / 2;
  }
  new ResizeObserver(resize).observe(canvas);

  // ---------- loop ----------
  const tmp = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const aimV = new THREE.Vector3();
  const cen = new THREE.Vector3();
  const vRight = new THREE.Vector3();
  const vUp = new THREE.Vector3();
  const VIEW_THREAD = new THREE.Vector3(0.15, 0.3, 1).normalize();
  const placed = [];
  const rects = [];
  const discs = [];
  let stageT = 0;
  let headS = 0;
  let photoMix = 1;

  function sceneCamera(w) {
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fit = (R, fw, fh) => Math.max(R / (tanV * fh), R / (tanV * camera.aspect * fw)) * 1.08;
    const desk = !portrait() && w >= 900;
    const aim = aimV.copy(baseTarget);
    let dist = camDist(), offX = 0, offY = 0, view = null, spin = 0.35;
    const cluster = (pred, src = 'rp') => {
      cen.set(0, 0, 0); let c = 0;
      for (const n of nodes) if (pred(n)) { cen.add(n[src]); c++; }
      if (!c) return 6;
      cen.divideScalar(c);
      let R = 0;
      for (const n of nodes) if (pred(n)) R = Math.max(R, n[src].distanceTo(cen) + n.r * 1.6);
      return Math.max(R, 5);
    };
    switch (S.name) {
      case 'intro': case 'welcome': spin = 0.2; break;
      case 'index': {
        const R = catFocus ? cluster((n) => n.cat === catFocus) : cluster((n) => n.sc > 0.3);
        aim.copy(cen);
        dist = desk ? fit(R, 0.52, 0.85) : fit(R, 0.92, 0.45);
        if (desk) offX = 0.42; else offY = 0.3;
        break;
      }
      case 'thread': case 'timeline': {
        // framed from the settled web (not the moving planets), so the line's anchors hold still
        const ps = portrait() ? 0.66 : 1;
        const R = cluster(() => true, 'pos') * ps;
        aim.copy(cen).multiplyScalar(ps);
        dist = desk ? fit(R, 0.8, 0.62) : fit(R, 0.92, 0.5);
        offY = 0.1;
        view = VIEW_THREAD; spin = 0;
        break;
      }
      case 'home':
        dist = camDist() * (desk ? 1.12 : 1.05);
        if (desk) { offX = 0.34; offY = 0.08; } else offY = 0.3;
        break;
      default: break;
    }
    return { aim, dist, offX, offY, view, spin, tanV };
  }

  // slower machines get a slightly softer picture instead of a stuttering one
  let slow = 0, seen = 0;
  function adapt(raw) {
    if (raw > 0.25) return; // a pause, not a slow frame
    seen++; slow += raw;
    if (seen < 90) return;
    if (slow / seen > 0.026 && quality > 0.8) {
      quality = Math.max(0.8, quality * 0.8);
      renderer.setPixelRatio(quality);
      resize();
    }
    seen = 0; slow = 0;
  }
  function frame() {
    requestAnimationFrame(frame);
    const raw = clock.getDelta();
    if (document.hidden) return;
    adapt(raw);
    step(raw);
  }
  function step(raw) {
    const dt = Math.min(raw, 0.05);
    stageT += dt;
    const t = stageT;
    const time = clock.elapsedTime;
    if (!reducedMotion) skyMat.uniforms.uTime.value += dt;

    // space fades in on load, then thins out as you scroll into the web
    skyIn = reducedMotion ? 1 : Math.min(1, skyIn + dt / 1.6);
    // one continuous fade from the name, through the welcome, down to a third
    const photoGoal = S.name === 'intro' ? 1 - 0.3 * easeInOutCubic(S.p) : S.name === 'welcome' ? 0.7 - 0.36 * easeInOutCubic(S.p) : 0.34;
    photoMix += (photoGoal - photoMix) * (reducedMotion ? 1 : 0.08);
    skyMat.uniforms.uRich.value = photoMix;
    skyMat.uniforms.uIn.value = easeOutCubic(skyIn);
    par.lerp(parGoal, reducedMotion ? 0 : 0.04);
    skyMat.uniforms.uPar.value.copy(par);
    mouse.lerp(mouseGoal, reducedMotion ? 1 : 0.12);
    mouseOn += ((reducedMotion ? 0 : mouseOnGoal) - mouseOn) * 0.05;
    skyMat.uniforms.uMouse.value.copy(mouse);
    skyMat.uniforms.uMouseOn.value = mouseOn;
    starMat.uniforms.uMouse.value.set(mouse.x * 2 - 1, mouse.y * 2 - 1);
    starMat.uniforms.uOn.value = mouseOn;
    starMat.uniforms.uTime.value = skyMat.uniforms.uTime.value;

    tick();
    layoutAnchors();
    computeTargets(time);

    const lit = litSet();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const small = w < 700;
    const anchored = S.name === 'thread' || S.name === 'timeline';
    const k = reducedMotion ? 0.35 : anchored || S.name === 'web' ? 0.14 : 0.075;
    // the planet the thread just reached gets its label
    let keyTl = -1;
    if (S.name === 'thread' && threadPull() < 0.05) {
      const d = threadDraw();
      if (d > 0 && d < 1) keyTl = Math.min(tlCount - 1, Math.floor(d * (tlCount - 1) + 0.02));
    }
    const pxPerUnit = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));

    for (const n of nodes) {
      const grow = reducedMotion ? 1 : easeOutExpo(clamp01((t - n.born) / 1.1));
      if (reducedMotion) { n.rp.lerp(n.tgt, k); n.sc = n.ts; }
      else if (n.drag) { n.rp.copy(n.drag); n.rv.set(0, 0, 0); n.sc += (n.ts - n.sc) * 0.2; }
      else {
        // a spring: nearly critically damped on the thread and timeline (a soft give, no wobble), a little looser in the web
        const K = anchored ? 130 : 95, C = anchored ? 20 : 12.5;
        n.rv.addScaledVector(goal.subVectors(n.tgt, n.rp), K * dt).multiplyScalar(Math.max(0, 1 - C * dt));
        n.rp.addScaledVector(n.rv, dt);
        n.sv = (n.sv + (n.ts - n.sc) * K * 1.3 * dt) * Math.max(0, 1 - C * dt);
        n.sc += n.sv * dt;
      }
      n.flash *= 0.94;
      const isLit = !lit || lit.has(n.id);
      n.dim += ((isLit ? 0 : 1) - n.dim) * 0.12;
      const s = n.r * grow * Math.max(n.sc, 0) * (1 - n.dim * 0.35) * (n === selected ? 1.25 : n === hovered ? 1.12 : 1);
      n.group.position.copy(n.rp);
      n.group.scale.setScalar(Math.max(s, 0.0001));
      n.group.visible = s > 0.002;
      n.coreMat.opacity = 1 - n.dim * 0.8;
      n.coreMat.emissiveIntensity = 2 + n.flash * 5;

      tmp.copy(n.rp).project(camera);
      const behind = tmp.z > 1;
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      const dist = camera.position.distanceTo(n.rp);
      const depthFade = THREE.MathUtils.clamp(1.35 - (dist - 30) / 60, 0.7, 1);
      const keyNode = keyTl >= 0 && n.tl === keyTl;
      const sceneLabels = S.name === 'web' || S.name === 'index' || S.name === 'home';
      const showLeaf = n.kind !== 'home' && isLit && n.sc > 0.5 && (keyNode || (sceneLabels && (!small || n.kind === 'hub' || (lit && lit.has(n.id)) || n.award || n.now)));
      const op = behind || !showLeaf ? 0 : grow * depthFade * (1 - n.dim * 0.85);
      const ly = y + s * pxPerUnit / dist + 8;
      n.label.style.transform = `translate3d(${x.toFixed(1)}px, ${ly.toFixed(1)}px, 0) translateX(-50%)`;
      n.label.classList.toggle('is-lit', (!!lit && lit.has(n.id) && (n === hovered || n === selected)) || keyNode);
      const focus = (lit && lit.has(n.id) && (hovered || selected)) || keyNode;
      const pri = focus ? 0 : n.kind === 'home' ? 1 : (n.award || n.now) ? 2 : n.kind === 'hub' ? 3 : 4;
      placed.push({ n, x, ly, op, pri, dist });
      discs.push({ n, x, y, r: s * pxPerUnit / dist, dist });
    }

    // Screen-space label culling: higher priority claims space first; anything covered, off-screen, under the text or colliding fades out.
    placed.sort((a, b) => a.pri - b.pri || a.dist - b.dist);
    rects.length = 0;
    if (selected && !small) rects.push({ x0: w - Math.min(440, w * 0.32) - 24, x1: w, y0: 0, y1: h });
    for (const el of S.textEls) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom > 0 && r.top < h && r.width) rects.push({ x0: r.left - 12, x1: r.right + 12, y0: r.top - 8, y1: r.bottom + 8 });
    }
    for (const p of placed) {
      const el = p.n.label;
      if (!p.n.lw) { p.n.lw = el.offsetWidth; p.n.lh = el.offsetHeight; }
      let target = p.op < 0.4 ? 0 : p.op;
      if (target > 0 && p.n.lw) {
        const r = { x0: p.x - p.n.lw / 2 - 4, x1: p.x + p.n.lw / 2 + 4, y0: p.ly - 2, y1: p.ly + p.n.lh + 2 };
        const off = r.x0 < 6 || r.x1 > w - 6 || r.y0 < 60 || r.y1 > h - 4;
        const occluded = p.pri > 0 && discs.some((d) => {
          if (d.n === p.n || d.dist >= p.dist - 0.5) return false;
          const nx = Math.max(r.x0, Math.min(d.x, r.x1)), ny = Math.max(r.y0, Math.min(d.y, r.y1));
          return Math.hypot(d.x - nx, d.y - ny) < d.r;
        });
        if (off || occluded || rects.some((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0)) target = 0;
        else rects.push(r);
      }
      p.n.lop = (p.n.lop ?? 0) + (target - (p.n.lop ?? 0)) * (reducedMotion ? 1 : 0.32);
      el.style.opacity = p.n.lop.toFixed(3);
    }
    placed.length = 0;
    discs.length = 0;

    for (const e of edges) {
      const p = e.line.geometry.attributes.position;
      p.setXYZ(0, e.a.rp.x, e.a.rp.y, e.a.rp.z);
      p.setXYZ(1, e.b.rp.x, e.b.rp.y, e.b.rp.z);
      p.needsUpdate = true;
      const grow = reducedMotion ? 1 : clamp01((t - Math.max(e.a.born, e.b.born) - 0.2) / 0.8);
      const target = edgeTarget(e, lit) * grow;
      e.line.material.opacity += (target - e.line.material.opacity) * 0.15;
      e.line.visible = e.line.material.opacity > 0.004;
    }

    // the thread: stitched through the planets in date order, then pulled taut into the timeline's line.
    // The planets and both loose ends are on springs, so it stretches, overshoots and settles like elastic.
    {
      const draw = threadDraw(), pull = threadPull();
      headS += ((draw * (tlCount - 1)) - headS) * (reducedMotion ? 1 : Math.min(1, dt * 9));
      const headF = headS;
      const hi = Math.min(tlCount - 2, Math.floor(headF));
      const head = tmp.copy(timeline[hi].rp).lerp(timeline[hi + 1].rp, headF - hi);
      timeline.forEach((n, i) => ctrl[i + 1].copy(i <= headF ? n.rp : head));
      const endGoals = [goal.copy(timeline[0].rp).lerp(lineA, pull).clone(), (draw >= 1 ? timeline[tlCount - 1].rp : head).clone().lerp(lineB, pull)];
      ends.forEach((e, i) => {
        if (!e.on || reducedMotion) { e.p.copy(endGoals[i]); e.v.set(0, 0, 0); e.on = S.name === 'thread'; }
        else {
          e.v.addScaledVector(endGoals[i].sub(e.p), 110 * dt).multiplyScalar(Math.max(0, 1 - 19 * dt));
          e.p.addScaledVector(e.v, dt);
        }
        if (S.name !== 'thread') e.on = false;
      });
      ctrl[0].copy(ends[0].p);
      ctrl[tlCount + 1].copy(ends[1].p);
      curveInto(ctrl, thread.geometry.attributes.position);
      const target = S.name === 'thread' && draw > 0 ? 0.9 * (1 - clamp01((S.p - TH.fadeFrom) / (1 - TH.fadeFrom))) : 0;
      thread.material.opacity += (target - thread.material.opacity) * (S.name === 'thread' ? 0.3 : 0.15);
      thread.visible = thread.material.opacity > 0.004;

      const act = timeline[activeTl()];
      const sp = stem.geometry.attributes.position;
      const slot = slots[act.tl];
      sp.setXYZ(0, slot.x, slot.y, slot.z);
      sp.setXYZ(1, act.rp.x, act.rp.y, act.rp.z);
      sp.needsUpdate = true;
      const st = S.name === 'timeline' ? 0.45 : 0;
      stem.material.opacity += (st - stem.material.opacity) * 0.12;
      stem.visible = stem.material.opacity > 0.004;
    }

    for (const p of pops) {
      const kk = (time - p.t0) / 0.9;
      p.mesh.visible = kk >= 0 && kk < 1;
      if (!p.mesh.visible) continue;
      p.mesh.position.copy(p.at);
      p.mesh.quaternion.copy(camera.quaternion);
      p.mesh.scale.setScalar((0.6 + easeOutCubic(kk) * 2.6) * p.size);
      p.mesh.material.opacity = (1 - kk) * 0.7;
    }

    const cam = sceneCamera(w);
    controls.enabled = !anchored && !grab;
    controls.autoRotate = !selected && !reducedMotion && cam.spin > 0;
    controls.autoRotateSpeed = cam.spin;
    if (selected) {
      // camera flight to a selected planet, keeping it clear of the panel
      const right = tmp.setFromMatrixColumn(camera.matrixWorld, 0);
      const up = goal.setFromMatrixColumn(camera.matrixWorld, 1);
      const aim = aimV.copy(selected.rp);
      if (small) aim.addScaledVector(up, -7); else aim.addScaledVector(right, 5.2);
      controls.target.lerp(aim, 0.06);
      tmp.copy(camera.position).sub(controls.target).normalize();
      goal.copy(controls.target).addScaledVector(tmp, small ? 50 : 30);
      camera.position.lerp(goal, 0.05);
    } else if (!dragging) {
      vRight.setFromMatrixColumn(camera.matrixWorld, 0);
      vUp.setFromMatrixColumn(camera.matrixWorld, 1);
      const halfH = cam.dist * cam.tanV, halfW = halfH * camera.aspect;
      cam.aim.addScaledVector(vRight, -cam.offX * halfW).addScaledVector(vUp, -cam.offY * halfH);
      const kc = reducedMotion ? 0.3 : 0.06;
      controls.target.lerp(cam.aim, kc);
      tmp.copy(camera.position).sub(controls.target);
      let len = tmp.length();
      tmp.normalize();
      if (cam.view && (anchored || performance.now() - lastDrag > 3500)) tmp.lerp(cam.view, reducedMotion ? 1 : 0.035).normalize();
      len += (cam.dist - len) * kc;
      camera.position.copy(controls.target).addScaledVector(tmp, len);
    }
    controls.update();
    if (nebFrame++ % 4 === 0) bakeNebula();
    renderer.render(scene, camera);
  }

  const api = {
    nodes,
    select(id) {
      selected = id ? byId.get(id) : null;
      onSelect && onSelect(selected);
    },
    focusCategory(cat) {
      catFocus = cat;
      if (selected) { selected = null; onSelect && onSelect(null); }
    },
    setScene(name, p = 0, textEls = []) {
      if (name !== S.name) {
        if (selected) api.select(null);
        if (name !== 'index') catFocus = null;
        hovered = null;
      }
      S.name = name; S.p = p; S.textEls = textEls;
    },
  };

  resize();
  frame();
  return api;
}
