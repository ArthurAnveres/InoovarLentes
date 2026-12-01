import * as THREE from '../assets/vendor/three.module.min.js';
import { RoomEnvironment } from '../assets/vendor/RoomEnvironment.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

// [progresso, x, y, z, rotX, rotY, rotZ, hastes (1 = fechadas), opacidade]
const KEYS = [
  [0.0, 0.4, -4.6, -30, 0.55, -2.5, 0.35, 1, 1],
  [0.1, 0.5, -2.6, -21, 0.45, -1.9, 0.28, 1, 1],
  [0.3, 0.35, 0.05, -6, 0.2, -0.85, 0.12, 0.55, 1],
  [0.46, 0, 0, 2.6, 0.04, 0.14, 0, 0, 1],
  [0.6, 0, 0, 3.4, 0, -0.04, 0, 0, 1],
  [0.8, 0, -0.04, 8.3, 0, 0, 0, 0, 1],
  [0.87, 0, -0.04, 9.7, 0, 0, 0, 0, 0],
  [1.0, 0, -0.04, 9.7, 0, 0, 0, 0, 0],
];

function sampleKeys(p) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smooth(a[0], b[0], p);
  return a.map((v, k) => lerp(v, b[k], t));
}

const SCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const COVER = /* glsl */ `
  uniform vec2 uRes;
  uniform vec2 uCover;
  uniform vec2 uShift;
  uniform float uZoom;
  vec2 coverUv(vec2 frag) {
    vec2 s = frag / uRes;
    return (s - 0.5) * uCover / uZoom + 0.5 + uShift;
  }
`;

const BG_FRAG = /* glsl */ `
  uniform sampler2D uSharp;
  uniform sampler2D uBlur;
  uniform float uFocus;
  ${COVER}
  varying vec2 vUv;
  void main() {
    vec2 uv = coverUv(gl_FragCoord.xy);
    vec3 blur = texture2D(uBlur, uv).rgb;
    vec3 sharp = texture2D(uSharp, uv).rgb;
    float g = dot(blur, vec3(0.299, 0.587, 0.114));
    blur = mix(vec3(g), blur, 0.7);
    vec3 col = mix(blur * 0.5, sharp * 0.92, uFocus);
    vec2 q = vUv - 0.5;
    col *= 1.0 - dot(q, q) * mix(1.4, 0.6, uFocus);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const LENS_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec2 vLocal;
  varying float vRadial;
  attribute float radial;
  void main() {
    vLocal = position.xy;
    vRadial = radial;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = -mv.xyz;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const LENS_FRAG = /* glsl */ `
  uniform sampler2D uSharp;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uGlint;
  ${COVER}
  varying vec3 vN;
  varying vec3 vV;
  varying vec2 vLocal;
  varying float vRadial;
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    if (!gl_FrontFacing) n = -n;
    float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
    vec2 uv = coverUv(gl_FragCoord.xy) + n.xy * 0.035;
    vec3 col = texture2D(uSharp, uv).rgb * 1.06;

    float fres = pow(1.0 - ndv, 2.5);
    vec3 ar = mix(vec3(0.46, 0.80, 0.81), vec3(0.89, 0.77, 0.64), 0.5 + 0.5 * sin(vLocal.x * 2.0 + vLocal.y * 3.0 + uTime * 0.4));
    col += ar * fres * 0.55;

    float d = vLocal.x * 0.7 + vLocal.y;
    float band = smoothstep(0.22, 0.0, abs(d - mix(-1.6, 1.6, uGlint)));
    col += band * 0.22;
    col *= 1.0 - smoothstep(0.8, 1.0, vRadial) * 0.16;

    gl_FragColor = vec4(col, uOpacity);
  }
`;

function loadTexture(loader, url) {
  return new Promise((resolve, reject) => {
    loader.load(url, (t) => {
      t.colorSpace = THREE.NoColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      resolve(t);
    }, undefined, reject);
  });
}

const LENS = { a: 0.98, b: 0.72, n: 2.9, cx: 1.18 };
const SEG = 120;

// Contorno "shape" moderno: retangular arredondado, mais largo no topo e recortado no lado nasal.
function contour(theta, side, a, bt, bb) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const e = 2 / LENS.n;
  let x = a * Math.sign(c) * Math.abs(c) ** e;
  const yn = Math.sign(s) * Math.abs(s) ** e;
  const y = yn * (yn > 0 ? bt : bb);
  x *= 1 + 0.08 * yn;
  if (x * side < 0 && yn < 0) x *= 1 - 0.2 * (-yn) ** 1.4;
  return [x, y];
}

function contourPoints(side, a, bt, bb) {
  const pts = [];
  for (let i = 0; i < SEG; i++) {
    const [x, y] = contour((i / SEG) * Math.PI * 2, side, a, bt, bb);
    pts.push(new THREE.Vector2(x, y));
  }
  return pts;
}

function lensGeometry(side) {
  const rings = 14;
  const positions = [0, 0, -0.08];
  const radial = [0];
  for (let r = 1; r <= rings; r++) {
    const f = r / rings;
    for (let i = 0; i < SEG; i++) {
      const [x, y] = contour((i / SEG) * Math.PI * 2, side, LENS.a * 1.02, LENS.b * 1.02, LENS.b * 1.02);
      positions.push(x * f, y * f, -0.08 * (1 - f * f));
      radial.push(f);
    }
  }
  const index = [];
  for (let i = 0; i < SEG; i++) index.push(0, 1 + i, 1 + ((i + 1) % SEG));
  for (let r = 1; r < rings; r++) {
    const a0 = 1 + (r - 1) * SEG;
    const b0 = 1 + r * SEG;
    for (let i = 0; i < SEG; i++) {
      const j = (i + 1) % SEG;
      index.push(a0 + i, b0 + i, b0 + j, a0 + i, b0 + j, a0 + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('radial', new THREE.Float32BufferAttribute(radial, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function buildGlasses(frameMat, metalMat, lensMat) {
  const root = new THREE.Group();
  const { a, b, cx } = LENS;
  const depth = 0.15;
  const bevel = { depth, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 4, curveSegments: 1 };

  for (const side of [-1, 1]) {
    const outer = new THREE.Shape(contourPoints(side, a + 0.11, b + 0.17, b + 0.09));
    outer.holes.push(new THREE.Path(contourPoints(side, a, b, b)));
    const rimGeo = new THREE.ExtrudeGeometry(outer, bevel);
    rimGeo.translate(side * cx, 0, -depth / 2);
    root.add(new THREE.Mesh(rimGeo, frameMat));

    const lens = new THREE.Mesh(lensGeometry(side), lensMat);
    lens.position.x = side * cx;
    lens.renderOrder = 1;
    root.add(lens);

    for (const dx of [-0.07, 0.07]) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 16), metalMat);
      rivet.rotation.x = Math.PI / 2;
      rivet.position.set(side * (cx + a - 0.3 + dx), b + 0.085, -depth / 2 - 0.045);
      root.add(rivet);
    }
  }

  const gap = cx - a * 1.04;
  const bridge = new THREE.Shape();
  bridge.moveTo(-gap - 0.2, 0.74);
  bridge.lineTo(gap + 0.2, 0.74);
  bridge.lineTo(gap + 0.2, 0.3);
  bridge.quadraticCurveTo(0, 0.5, -gap - 0.2, 0.3);
  bridge.closePath();
  const bridgeGeo = new THREE.ExtrudeGeometry(bridge, { ...bevel, bevelSize: 0.02 });
  bridgeGeo.translate(0, 0, -depth / 2);
  root.add(new THREE.Mesh(bridgeGeo, frameMat));

  const temple = new THREE.Shape();
  temple.moveTo(0, 0.1);
  temple.bezierCurveTo(1.2, 0.09, 2.4, 0.07, 3.05, 0.06);
  temple.bezierCurveTo(3.4, 0.04, 3.62, -0.2, 3.8, -0.5);
  temple.lineTo(3.68, -0.56);
  temple.bezierCurveTo(3.5, -0.26, 3.3, -0.06, 3.0, -0.05);
  temple.bezierCurveTo(2.4, -0.05, 1.2, -0.08, 0, -0.1);
  temple.closePath();
  const templeGeo = new THREE.ExtrudeGeometry(temple, {
    depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 24,
  });
  templeGeo.translate(0, 0, -0.035);
  templeGeo.rotateY(-Math.PI / 2);

  const hingeGeo = new THREE.BoxGeometry(0.1, 0.12, 0.36);
  const temples = [];
  const outerX = cx + a + 0.09;
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * outerX, 0.36, side < 0 ? 0.12 : 0.2);
    pivot.add(new THREE.Mesh(templeGeo, frameMat));
    const plate = new THREE.Mesh(hingeGeo, metalMat);
    plate.position.set(side * -0.07, 0, 0.3);
    pivot.add(plate);
    pivot.userData.side = side;
    root.add(pivot);
    temples.push(pivot);
  }

  return { root, temples };
}

export async function initGlasses({ section, canvas, onFrame }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
  camera.position.set(0, 0, 10);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xfff1e0, 2.6);
  key.position.set(3, 4, 6);
  scene.add(key);
  const back = new THREE.DirectionalLight(0xe2c5a3, 2.4);
  back.position.set(2, 3, -6);
  scene.add(back);
  const rim = new THREE.PointLight(0x75cccf, 40, 20);
  rim.position.set(-4, -1, 2);
  scene.add(rim);

  const loader = new THREE.TextureLoader();
  const [sharp, blur] = await Promise.all([
    loadTexture(loader, 'assets/img/novas/hero.webp'),
    loadTexture(loader, 'assets/img/novas/hero-blur.webp'),
  ]);
  const imgAspect = sharp.image.width / sharp.image.height;

  const shared = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uCover: { value: new THREE.Vector2(1, 1) },
    uShift: { value: new THREE.Vector2(0, 0) },
    uZoom: { value: 1 },
    uSharp: { value: sharp },
    uTime: { value: 0 },
  };

  const bgMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, uBlur: { value: blur }, uFocus: { value: 0 } },
    vertexShader: SCREEN_VERT,
    fragmentShader: BG_FRAG,
    depthWrite: false,
    depthTest: false,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bg.frustumCulled = false;
  bg.renderOrder = -1;
  scene.add(bg);

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1114, metalness: 0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03,
    sheen: 0.12, sheenColor: new THREE.Color(0x75cccf), sheenRoughness: 0.5,
    envMapIntensity: 1.5, transparent: true,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2c5a3, metalness: 1, roughness: 0.2, envMapIntensity: 1.6, transparent: true,
  });
  const lensMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, uOpacity: { value: 1 }, uGlint: { value: 0 } },
    vertexShader: LENS_VERT,
    fragmentShader: LENS_FRAG,
    side: THREE.DoubleSide,
    transparent: true,
  });

  const { root, temples } = buildGlasses(frameMat, metalMat, lensMat);
  const holder = new THREE.Group();
  holder.add(root);
  scene.add(holder);

  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  let width = 0;
  let height = 0;
  let fit = 1;
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, width < 760 ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const screenAspect = width / height;
    shared.uRes.value.set(width * dpr, height * dpr);
    if (screenAspect > imgAspect) shared.uCover.value.set(1, imgAspect / screenAspect);
    else shared.uCover.value.set(screenAspect / imgAspect, 1);
    fit = clamp(camera.aspect / 1.5, 0.42, 1);
  }
  resize();
  window.addEventListener('resize', resize);

  let target = 0;
  let progress = 0;
  let visible = true;
  let last = performance.now();
  const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { rootMargin: '100px' });
  io.observe(section);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible) return;

    progress += (target - progress) * Math.min(1, dt * 7);
    const p = progress;
    const t = now / 1000;
    shared.uTime.value = t;

    const [, x, y, z, rx, ry, rz, fold, opacity] = sampleKeys(p);
    const early = 1 - smooth(0.08, 0.35, p);
    const settle = 1 - smooth(0.6, 0.8, p);

    pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 3);
    pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 3);

    holder.position.set(x * fit, y + Math.sin(t * 1.3) * 0.04 * settle, z);
    holder.rotation.set(
      rx + pointer.sy * 0.12 * settle,
      ry + Math.sin(t * 0.6) * 0.45 * early + pointer.sx * 0.22 * settle,
      rz + Math.sin(t * 0.9) * 0.03 * settle,
    );
    holder.scale.setScalar(lerp(fit, 1, smooth(0.62, 0.85, p)));

    for (const pivot of temples) {
      const s = pivot.userData.side;
      pivot.rotation.y = s < 0 ? lerp(-0.2, 1.5, fold) : lerp(0.2, -1.5, fold);
    }

    frameMat.opacity = opacity;
    metalMat.opacity = opacity;
    lensMat.uniforms.uOpacity.value = opacity;
    root.visible = opacity > 0.001;
    lensMat.uniforms.uGlint.value = (smooth(0.3, 0.55, p) + t * 0.05) % 1;

    const focus = smooth(0.66, 0.88, p);
    bgMat.uniforms.uFocus.value = focus;
    shared.uZoom.value = 1.06 - 0.06 * smooth(0.5, 0.95, p);
    shared.uShift.value.set(pointer.sx * -0.008, pointer.sy * 0.008);

    renderer.render(scene, camera);
    onFrame?.(p);
  }

  renderer.compile(scene, camera);
  requestAnimationFrame(frame);
  section.classList.add('is-ready');

  return {
    setProgress(p) {
      target = clamp(p);
    },
  };
}
