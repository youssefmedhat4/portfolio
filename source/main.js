import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import Lenis from 'lenis';
import * as G from './glsl.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
const sections = $$('main > section'), panels = sections.map(s => $('.panel', s)), stops = $$('[data-stop]');
// The flight ends at the last section. The page of further work scrolls over that scene, in between.
const bar = $('header'), more = $('#more'), spots = [...sections.slice(0, -1), more, sections.at(-1)];

/* ---------- language ---------- */
const title = { en: document.title, ar: 'يوسف مدحت، مواقع يمكنك الدخول إليها' };
$$('[data-ar]').forEach(e => { e.dataset.en = e.textContent; });
$$('[data-ar-href]').forEach(e => { e.dataset.enHref = e.getAttribute('href'); });
const toggle = $('#lang');
let arabic = new URLSearchParams(location.search).get('lang') === 'ar';
function setLang(ar) {
  arabic = ar; const l = ar ? 'ar' : 'en';
  root.lang = l; root.dir = ar ? 'rtl' : 'ltr'; document.title = title[l];
  $$('[data-ar]').forEach(e => { e.textContent = e.dataset[l]; });
  $$('[data-ar-href]').forEach(e => { e.href = e.dataset[l + 'Href']; });
  toggle.textContent = ar ? 'English' : 'العربية'; toggle.lang = ar ? 'en' : 'ar';
}
setLang(arabic);
toggle.onclick = () => { setLang(!arabic); history.replaceState(null, '', arabic ? '?lang=ar' : location.pathname); world?.wake(); };

/* ---------- scroll ---------- */
const lenis = reduced ? null : new Lenis({ lerp: .15 });
const go = i => { const y = spots[i].offsetTop; lenis ? lenis.scrollTo(y, { duration: 1.8, easing: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2 }) : scrollTo(0, y); };
$$('[data-go]').forEach(b => b.onclick = () => go(+b.dataset.go));
// Layout is measured when it changes, not on every frame.
let tall1 = 1, moreTop = 0, moreEnd = 0, lastTop = 0;
const measure = () => { tall1 = sections[0].offsetHeight; moreTop = more.offsetTop; moreEnd = moreTop + more.offsetHeight; lastTop = sections.at(-1).offsetTop; };
new ResizeObserver(measure).observe($('main')); measure();
const place = () => clamp(scrollY / tall1, 0, sections.length - 1);

let world = null;
try { world = await build(); } catch (e) { console.warn('3D is unavailable, showing the flat page.', e); }
if (!world) { root.classList.add('flat'); lenis?.destroy(); }

async function build() {
  const canvas = $('#world');
  const small = Math.min(innerWidth, innerHeight) < 600;
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true,powerPreference: 'high-performance' });
  // A font that fails or is slow must not hold back the world: the words are then drawn in the system font.
  await Promise.race([Promise.allSettled([document.fonts.load('700 80px Alexandria', 'Hello'), document.fonts.load('700 80px Alexandria', 'أهلا')]), new Promise(r => setTimeout(r, 3000))]);

  /* one palette per stop, from sunset through night to dawn */
  const C = h => new THREE.Color(h);
  const P = [
    { top: '#073a5c', mid: '#2b8199', hor: '#ffa869', sun: '#ffb066', acc: '#e8553a', dir: [-.5, .13, -1], stars: 0 },
    { top: '#011512', mid: '#064237', hor: '#1f9f73', sun: '#7dffc4', acc: '#25c98a', dir: [.7, .42, -1], stars: .8 },
    { top: '#33261f', mid: '#8a6a4f', hor: '#ffdcae', sun: '#ffe3b4', acc: '#d9a441', dir: [-.55, .16, -1], stars: 0 },
    { top: '#2b1230', mid: '#9a3340', hor: '#ff9a4a', sun: '#ff8a3c', acc: '#ffcf6b', dir: [.42, .1, -1], stars: 0 },
    { top: '#17357c', mid: '#4a73bd', hor: '#f0b3b0', sun: '#ffd2b8', acc: '#2d4fae', dir: [.62, .36, -1], stars: 0 },
    { top: '#040b20', mid: '#0f2c5c', hor: '#5a86b8', sun: '#cfe2ff', acc: '#ffb27a', dir: [.36, .4, -1], stars: 1 },
  ].map(p => ({ top: C(p.top), mid: C(p.mid), hor: C(p.hor), sun: C(p.sun), acc: C(p.acc), dir: new THREE.Vector3(...p.dir).normalize(), stars: p.stars }));

  // One 256px tile of noise, made once, so no pixel has to compute any.
  function noiseMap() {
    const n = 256, grid = (c, seed) => { const g = Float32Array.from({ length: c * c }, (_, i) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); });
      return (x, y) => { x *= c / n; y *= c / n; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p, q) => g[(q % c) * c + p % c]; return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); }; };
    const fbm = (base, seed, oct) => { const l = Array.from({ length: oct }, (_, o) => grid(base << o, seed + o)), f = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = .5, t = 0; for (const g of l) { s += g(x, y) * w; t += w; w *= .5; } f[y * n + x] = s / t; } return f; };
    const cloud = fbm(8, 1, 3), wave = fbm(8, 9, 3), ridge = fbm(8, 21, 4), px = new Uint8Array(n * n * 4), slope = v => clamp(128 + v * 1500, 0, 255);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; px.set([cloud[i] * 255, slope(wave[y * n + (x + 1) % n] - wave[i]), slope(wave[((y + 1) % n) * n + x] - wave[i]), ridge[i] * 255], i * 4); }
    const t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  const U = {
    uTop: { value: C(0) }, uMid: { value: C(0) }, uHor: { value: C(0) }, uSun: { value: C(0) }, uAcc: { value: C(0) }, uSunDir: { value: new THREE.Vector3() },
    uTime: { value: 0 }, uStars: { value: 0 }, uNoise: { value: noiseMap() },
  };
  const mat = (vertexShader, fragmentShader, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...uniforms }, ...o });
  const solid = (col, gloss = .4) => mat(G.solidV, G.solidF, { uCol: { value: C(col) }, uGloss: { value: gloss } });

  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 600);
  const dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat(G.domeV, G.domeF, {}, { side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
  dome.frustumCulled = false; dome.renderOrder = 10; scene.add(dome);

  /* water */
  const rip = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)), rings = { value: 0 }; let ripI = 0;
  const water = new Reflector(new THREE.PlaneGeometry(700, 700), {
    textureWidth: 1024, textureHeight: 1024, multisample: 0,
    shader: { name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader: G.waterV, fragmentShader: G.waterF },
  });
  Object.assign(water.material.uniforms, U, { uRip: { value: rip }, uRings: rings });
  // Phones redraw the reflection every second frame. The ripples hide the difference.
  const mirrorDraw = water.onBeforeRender; let odd = 0;
  water.onBeforeRender = (...a) => { if (!small || odd++ % 2 === 0) mirrorDraw.apply(water, a); };
  water.rotation.x = -Math.PI / 2; water.position.z = -90; scene.add(water);

  /* route: where the camera rests, and what stands in front of it */
  const REST = [18, -27, -82, -137, -192, -237], AT = [0, -45, -100, -155, -210, -255], EYE = 2.3, CROSS = [3.6, 4.1, 4.2, 3.7, 3, 0], LAST = AT.length - 1;

  /* the sculpture that reads two ways */
  const W = 11.5, HMAX = 4.6;
  function cells(text) {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    c.width = 1400; c.height = 700; x.font = '700 300px Alexandria'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 700, 350);
    const d = x.getImageData(0, 0, 1400, 700).data; let x0 = 1400, x1 = 0, y0 = 700, y1 = 0;
    for (let j = 0; j < 700; j += 2) for (let i = 0; i < 1400; i += 2) if (d[(j * 1400 + i) * 4 + 3] > 128) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    const s = Math.min(W / (x1 - x0), HMAX / (y1 - y0)), step = CELL / s, out = [];
    // rows are packed like honeycomb, so no grid shows
    for (let j = y0 + step / 2, odd = 0; j < y1 + step / 2; j += step * .87, odd ^= 1) for (let i = x0 + step * (odd ? 1 : .5); i < x1 + step / 2; i += step)
      if (d[(Math.min(699, Math.round(j)) * 1400 + Math.min(1399, Math.round(i))) * 4 + 3] > 110) out.push([(i - (x0 + x1) / 2) * s, -(j - (y0 + y1) / 2) * s]);
    for (let i = out.length - 1; i > 0; i--) { const k = Math.random() * (i + 1) | 0; [out[i], out[k]] = [out[k], out[i]]; }
    return out;
  }
  const CELL = .125;
  const words = ['Hello', 'أهلًا', 'Yalla', 'يلا'].map(cells), N = Math.max(...words.map(w => w.length));
  const quad = new THREE.PlaneGeometry(2, 2), geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.instanceCount = N;
  const w1 = new Float32Array(N * 4), w2 = w1.slice(), sc = w1.slice();
  for (let i = 0; i < N; i++) {
    const p = words.map(w => w[i % w.length]);
    w1.set([...p[0], ...p[1]], i * 4); w2.set([...p[2], ...p[3]], i * 4);
    const side = Math.random() < .5 ? -1 : 1;
    sc.set([side * (2.6 + Math.random() ** 1.5 * 15), .5 + Math.random() ** 1.4 * 11, 14 - Math.random() * 260, Math.random()], i * 4);
  }
  geo.setAttribute('w1', new THREE.InstancedBufferAttribute(w1, 4)); geo.setAttribute('w2', new THREE.InstancedBufferAttribute(w2, 4)); geo.setAttribute('sc', new THREE.InstancedBufferAttribute(sc, 4));
  const S = {
    uTurn: { value: arabic ? 1 : 0 }, uIntro: { value: reduced ? 1 : 0 }, uK: { value: 0 }, uFit: { value: 1 }, uCell1: { value: CELL * 1.03 }, uCell2: { value: CELL * 1.03 },
    uC1: { value: new THREE.Vector3(0, 4.9, AT[0]) }, uC2: { value: new THREE.Vector3(0, 4.9, AT[LAST]) },
    uE1: { value: new THREE.Vector3(0, EYE, REST[0]) }, uE2: { value: new THREE.Vector3(0, EYE, REST[LAST]) },
    uRayO: { value: new THREE.Vector3(0, -99, 0) }, uRayD: { value: new THREE.Vector3(0, 0, -1) },
  };
  const pieces = new THREE.Mesh(geo, mat(G.pieceV, G.pieceF, S, { transparent: true })); pieces.frustumCulled = false; scene.add(pieces);

  /* monuments */
  const load = new THREE.TextureLoader();
  const pic = src => { const t = load.load(src, t => { gl.initTexture(t); wake(); }); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const films = [];
  const film = (src, stop, poster, from = 0) => {
    const v = Object.assign(document.createElement('video'), { src, muted: true, loop: true, playsInline: true, preload: 'none' });
    v.addEventListener('loadedmetadata', () => { v.currentTime = from; }, { once: true });
    const t = new THREE.VideoTexture(v), still = pic(poster), f = { v, t, still, stop, m: null }; films.push(f); return f;
  };
  const screen = (g, w, h, map, o = {}) => new THREE.Mesh(g, mat(G.screenV, G.screenF, {
    uSize: { value: new THREE.Vector2(w, h) }, uMap: { value: map }, uCrop: { value: new THREE.Vector4(...(o.crop || [0, 0, 1, 1])) },
    uDepth: { value: o.depth || 0 }, uFade: { value: 1 }, uVideo: { value: 0 }, uGain: { value: o.gain || 1 },
  }, { transparent: true }));
  const add = (g, m, x = 0, y = 0, z = 0, p = scene) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
  const disc = (p, r, m, n = 3) => { for (let i = 0; i < n; i++) add(new THREE.CylinderGeometry(r - i * .75, r - i * .75, .3, 96), m, 0, i * .3, 0, p); };
  const ball = (p, r, x, y, z, m) => add(new THREE.SphereGeometry(r, 48, 32), m, x, y, z, p);
  const halo = (p, w, h, col, y, z) => { const o = add(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: G.haloF, uniforms: { uCol: { value: C(col) }, uFade: { value: 1 } }, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 0, y, z, p); return o; };
  const quadV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }';
  const shade = (p, w, d, x, y, z, a = .55, ry = 0) => { const o = add(new THREE.PlaneGeometry(w, d), new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: G.shadowF, uniforms: { uCol: { value: C('#050510') }, uFade: { value: a } }, transparent: true, depthWrite: false }), x, y, z, p); o.rotation.set(-Math.PI / 2, 0, ry); return o; };
  const arch = (w, h, P = THREE.Shape) => { const s = new P(), r = w / 2; s.moveTo(-r, -h / 2); s.lineTo(r, -h / 2); s.lineTo(r, h / 2 - r); s.absarc(0, h / 2 - r, r, 0, Math.PI); s.lineTo(-r, -h / 2); return s; };
  const round = (w, h, r, P = THREE.Shape) => { const s = new P(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const extrude = (s, d, b = .06) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 48 }); g.translate(0, 0, -d / 2); return g; };
  const groups = AT.map((z, i) => { const g = new THREE.Group(); g.position.z = z; g.visible = false; if (i && i < LAST) scene.add(g); return g; });

  // Lead X: a cinema wall you leave through
  const lead = groups[1], ink = solid('#0c3a30', 1), jade = solid('#1d8a66', 1.2);
  { const s = round(12.6, 8.4, .5), h = round(10.9, 6.13, .12, THREE.Path); s.holes.push(h);
    add(extrude(s, 1.7), ink, 0, 4.5, 0, lead); disc(lead, 10.5, ink); ball(lead, 1.15, -5.6, 1.9, 5.2, jade); ball(lead, .45, -3.7, 1.2, 6, solid('#e9f5ef', 1.2)); ball(lead, .8, 6.4, 1.55, 4.4, ink);
    shade(lead, 17, 5, 0, .76, .3, .7); shade(lead, 4, 3, -5.6, .77, 5.2); shade(lead, 1.6, 1.2, -3.7, .77, 6); shade(lead, 2.8, 2, 6.4, .77, 4.4); }
  const f1 = film(small ? 'media/leadx-s.mp4' : 'media/leadx.mp4', 1, 'media/leadx.webp', 6);
  f1.m = screen(new THREE.PlaneGeometry(10.9, 6.13), 10.9, 6.13, f1.still, { gain: 1.25 }); f1.m.position.set(0, 4.5, .2); lead.add(f1.m);
  const glow = halo(lead, 30, 20, '#1fae7a', 4.8, -2.5);

  // NARA: three arches, each a window into the property
  const nara = groups[3], clay = solid('#d8795a', .3), clayD = solid('#b2503f', .3);
  disc(nara, 12, clayD);
  const windows = [];
  for (const [w, h, x, z, a, src, crop] of [[5.4, 8.2, 0, 0, 0, 'media/nara-day.webp'], [4, 6.2, -6.1, 1.7, .42, 'media/nara-in.webp'], [4, 6.2, 6.1, 1.7, -.42, 'media/nara-out.webp']]) {
    const s = arch(w + 1.3, h + .65), g = new THREE.Group(); g.position.set(x, .9 + h / 2, z); g.rotation.y = a; nara.add(g);
    s.holes.push(new THREE.Path(arch(w, h).getPoints(48).map(p => new THREE.Vector2(p.x, p.y - .325))));
    add(extrude(s, 1.5), clay, 0, .325, 0, g); shade(nara, w * 1.7, 4.4, x, .77 + w * .001, z, .6, a);
    const m = screen(new THREE.ShapeGeometry(arch(w, h), 48), w, h, pic(src), { depth: .28, crop, gain: 1.1 }); m.position.z = -.45; g.add(m); windows.push(m);
  }
  ball(nara, 1.1, -3.4, 1.9, 5, solid('#ffd9a0', 1)); ball(nara, .5, 3.2, 1.25, 5.6, clay); shade(nara, 3.6, 2.8, -3.4, .78, 5); shade(nara, 1.7, 1.3, 3.2, .78, 5.6);

  // Luma: phones standing in the water like stones
  const luma = groups[4], bone = solid('#f3f1f2', 1), slate = solid('#20294a', 1.2);
  disc(luma, 9, bone, 2);
  const phones = [];
  const f2 = film(small ? 'media/luma-s.mp4' : 'media/luma.mp4', 4, 'media/luma-home.webp');
  for (const [x, z, a, h, map] of [[0, 0, 0, 7.6, f2.still], [-4.7, 1.6, .4, 6.4, pic('media/luma-booked.webp')], [4.7, 1.6, -.4, 6.4, pic('media/luma-home.webp')]]) {
    const w = h * .4625, g = new THREE.Group(); g.position.set(x, .75 + h / 2, z); g.rotation.y = a; luma.add(g); shade(luma, w * 1.9, 3, x, .47 + w * .001, z, .5, a);
    add(extrude(round(w + .26, h + .26, .48), .28, .05), slate, 0, 0, 0, g);
    const m = screen(new THREE.ShapeGeometry(round(w, h, .38), 12), w, h, map, { gain: .97 }); m.position.z = .2; g.add(m); phones.push(g); if (!x) f2.m = m;
  }
  ball(luma, .9, -2.6, 1.35, 5.4, solid('#8fb0e6', 1.2)); ball(luma, 1.4, 4.6, 1.85, -3.4, bone); ball(luma, .42, 2.5, .88, 5.2, solid('#f2a58f', 1)); shade(luma, 3, 2.4, -2.6, .48, 5.4, .45); shade(luma, 1.4, 1.1, 2.5, .48, 5.2, .45);

  // Mirrora: three gold mirrors, and the way on leads through the middle one
  const mirr = groups[2], gold = solid('#d8a94e', 2.2), stone = solid('#8d7f70', .6);
  disc(mirr, 11, stone);
  const f3 = film(small ? 'media/mirrora-s.mp4' : 'media/mirrora.mp4', 2, 'media/mirrora-shape.webp'), glass = [], glows = [];
  for (const [w, h, x, z, a, map] of [[5.6, 8.4, 0, 0, 0, f3.still], [3.7, 5.75, -5.9, 1.9, .42, pic('media/mirrora-room.webp')], [3.7, 5.75, 5.9, 1.9, -.42, pic('media/mirrora-hall.webp')]]) {
    const s = arch(w + .56, h + .28), g = new THREE.Group(); g.position.set(x, 1 + h / 2, z); g.rotation.y = a; mirr.add(g);
    s.holes.push(new THREE.Path(arch(w, h).getPoints(48).map(p => new THREE.Vector2(p.x, p.y))));
    add(extrude(s, .5, .1), gold, 0, 0, 0, g); shade(mirr, w * 1.7, 4, x, .77 + w * .001, z, .55, a);
    glows.push(halo(g, w * 2.3, h * 1.7, '#ffc27a', 0, -.6));
    const m = screen(new THREE.ShapeGeometry(arch(w, h), 48), w, h, map, { gain: 1 }); m.position.z = -.1; g.add(m); glass.push(m);
  }
  f3.m = glass[0];
  ball(mirr, .9, -3, 1.7, 5.2, gold); ball(mirr, .42, 2.9, 1.2, 5.8, stone); shade(mirr, 3, 2.3, -3, .78, 5.2); shade(mirr, 1.4, 1.1, 2.9, .78, 5.8);

  /* sizes */
  let w = 1, h = 1, tall = false, fits = [1, 1, 1, 1, 1, 1], ratio = Math.min(devicePixelRatio, small ? 1.8 : 1.5), mirror = small ? .3 : .42;
  const floor = Math.min(devicePixelRatio, small ? 1.3 : 1);
  function size() {
    w = canvas.clientWidth; h = canvas.clientHeight; tall = w / h < .85; cam.aspect = w / h; cam.fov = tall ? 58 : 40;
    const vis = 2 * 18 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect;
    fits = [W, 12.9, 16, 17, 13.4, W].map((x, i) => Math.min(1, vis * (tall ? .94 : i && i < LAST ? .56 : .74) / x));
    groups.forEach((g, i) => g.scale.setScalar(fits[i])); S.uFit.value = fits[0];
    gl.setPixelRatio(ratio); gl.setSize(w, h, false);
    const r = Math.min(720, Math.round(h * ratio * mirror)); water.getRenderTarget().setSize(Math.round(r * Math.min(2, w / h)), r); wake();
  }
  // The canvas is as tall as the screen without the address bar, so the bar sliding away mid-scroll rebuilds nothing.
  addEventListener('resize', () => { if (canvas.clientWidth !== w || canvas.clientHeight !== h) size(); });

  /* pointer: parts the blocks, leaves rings on the water, leans the camera */
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: false }, ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(); let lastRip = 0;
  const drop = amp => { v2.set(ptr.tx, ptr.ty); ray.setFromCamera(v2, cam); if (ray.ray.intersectPlane(flat, hit) && hit.distanceTo(cam.position) < 60) rip[ripI++ % 6].set(hit.x, hit.z, U.uTime.value, amp); };
  if (!reduced) {
    addEventListener('pointermove', e => { ptr.tx = e.clientX / w * 2 - 1; ptr.ty = 1 - e.clientY / h * 2; ptr.on = e.pointerType === 'mouse'; if (ptr.on && ptr.ty < 0 && U.uTime.value - lastRip > .14) { lastRip = U.uTime.value; drop(.1); } }, { passive: true });
    addEventListener('pointerdown', e => { ptr.tx = e.clientX / w * 2 - 1; ptr.ty = 1 - e.clientY / h * 2; drop(.3); }, { passive: true });
    root.addEventListener('pointerleave', () => { ptr.on = false; });
  }

  const travel = f => { const e = clamp((f - .1) / .82), s = e * e * e * (e * (e * 6 - 15) + 10); return s * .955 + f * .045; };
  let turn = arabic ? 1 : 0, turnV = 0, side = arabic ? -1 : 1, shown = -1, dirty = true;
  const wake = () => { dirty = true; };

  function pose(k, dt) {
    const i = Math.min(LAST - 1, Math.floor(k)), f = k - i, t = travel(f), arc = Math.sin(Math.PI * t);
    const z = lerp(REST[i], REST[i + 1], t);
    cam.position.set(0, EYE + (CROSS[i] - EYE) * ss(0, .4, t) * (1 - ss(.45, .9, t)) + Math.sin(U.uTime.value * .5) * .05, z);
    // palettes change while passing through the monument
    const m = ss(.3, .62, t), a = P[i], b = P[i + 1];
    for (const n of ['top', 'mid', 'hor', 'sun', 'acc']) U['u' + n[0].toUpperCase() + n.slice(1)].value.lerpColors(a[n], b[n], m);
    U.uSunDir.value.lerpVectors(a.dir, b.dir, m).normalize(); U.uStars.value = lerp(a.stars, b.stars, m);
    // the subject stands opposite the text, and swaps sides with the language
    const wt = n => n > 0 && n < LAST ? 1 : 0, sh = lerp(wt(i) * (1 - ss(.02, .3, t)), wt(i + 1) * ss(.6, 1, t), t < .5 ? 0 : 1);
    if (tall) cam.setViewOffset(w, h, 0, h * .13 , w, h); else cam.setViewOffset(w, h, -side * sh * w * .15, 0, w, h);
    cam.rotation.set((tall ? .1 : .115) - arc * .05 - ptr.y * -.012, -ptr.x * .03 + arc * (i % 2 ? .05 : -.05), arc * (i % 2 ? -.035 : .035));
    cam.position.x += ptr.x * .55 * (1 - arc); cam.position.y += ptr.y * .22 * (1 - arc);
    cam.updateMatrixWorld();
    // monuments rise from the water as you approach
    groups.forEach((g, n) => { if (!n || n >= LAST) return; const r = ss(n - .62, n - .06, k), out = k < n + .75; g.visible = r > 0 && out; g.position.y = (r - 1) * 11.5 * fits[n]; });
    f1.m.material.uniforms.uFade.value = 1 - ss(1.38, 1.52, k); f1.m.visible = k < 1.53; glow.material.uniforms.uFade.value = .5 * (1 - ss(1.2, 1.45, k));
    windows[0].material.uniforms.uFade.value = 1 - ss(3.38, 3.52, k); windows[0].visible = k < 3.53;
    phones[0].position.y = 4.55 - ss(4.22, 4.46, k) * 9.5;
    glass[0].material.uniforms.uFade.value = 1 - ss(2.38, 2.52, k); glass[0].visible = k < 2.53; for (const o of glows) o.material.uniforms.uFade.value = .55 * (1 - ss(2.2, 2.45, k));
    S.uK.value = k;
  }

  /* text follows the same clock */
  const seenAs = [];
  function text(k) {
    panels.forEach((p, i) => { const d = k - i, o = d < 0 ? ss(-.16, -.02, d) : i === LAST ? 1 : 1 - ss(.1, .28, d); if (o === seenAs[i]) return; seenAs[i] = o; p.style.opacity = o; p.style.transform = `translate3d(0,${d < 0 ? (1 - o) * 40 : -(1 - o) * 40}px,0)`; p.classList.toggle('off', o < .5); });
    const n = Math.round(k) + (scrollY > lastTop - h / 2 ? 1 : 0); if (n !== shown) { shown = n; stops.forEach((s, i) => i === n ? s.setAttribute('aria-current', 'true') : s.removeAttribute('aria-current')); }
  }
  // Faded links stay in the tab order, so travel to a section when focus lands in it.
  sections.forEach((s, i) => s.addEventListener('focusin', () => { if (Math.abs(scrollY - s.offsetTop) > s.offsetHeight * .3) go(spots.indexOf(s)); }));

  size();
  // Compile every monument now, so the first flight does not stall.
  pose(0, 0); groups.forEach(g => { g.visible = true; }); await gl.compileAsync(scene, cam);
  // Compiling is not enough: shapes reach the graphics chip on their first draw. Draw everything once, still hidden.
  const culled = []; scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  gl.render(scene, cam); for (const o of culled) o.frustumCulled = true;
  const touch = matchMedia('(pointer:coarse)').matches; let moving = false, k = place(), last = performance.now(), slow = 0, seen = 0, intro = reduced ? 1 : 0, still = -1;
  function frame(now) {
    requestAnimationFrame(frame); lenis?.raf(now);
    if (document.hidden || document.visibilityState === 'hidden') { last = now; return; }
    const raw = now - last, dt = Math.min(.05, raw / 1000); last = now;
    const at = place(), top = moreTop - scrollY, end = moreEnd - scrollY; text(at);
    // Lenis smooths a wheel but leaves touch alone, so on phones the camera eases after the finger instead.
    const was = k; k = touch && !reduced ? lerp(k, at, 1 - Math.exp(-dt * 9)) : at; moving = Math.abs(k - was) > dt * .04;
    bar.classList.toggle('solid', top < -180 && end > 330); if (top < -270 && end > h + 330) { seen = 0; return; } // fully covered: nothing to draw
    if (reduced) { // no flight: cut to the nearest stop, and draw only when something changed
      const n = Math.round(k); if (n === still && !dirty) return;
      const first = still < 0; still = n; dirty = false; turn = S.uTurn.value = arabic ? 1 : 0; side = arabic ? -1 : 1;
      if (!first) canvas.animate([{ opacity: 0 }, { opacity: 1 }], 350);
      U.uTime.value = 4; pose(Math.min(n, LAST - .0001), 0); swap(k); gl.render(scene, cam); return;
    }
    U.uTime.value += dt; rings.value = rip.some(r => U.uTime.value - r.z < 3) ? 1 : 0;
    intro = Math.min(1, intro + dt / 2.6); S.uIntro.value = 1 - (1 - intro) ** 3;
    turnV += ((arabic ? 1 : 0) - turn) * 16 * dt - turnV * 7 * dt; turn += turnV * dt; S.uTurn.value = turn;
    side += ((arabic ? -1 : 1) - side) * (1 - Math.exp(-dt * 3.2));
    const e = 1 - Math.exp(-dt * 5); ptr.x += (ptr.tx - ptr.x) * e; ptr.y += (ptr.ty - ptr.y) * e;
    pose(Math.min(k, LAST - .00001), dt);
    if (ptr.on) { v2.set(ptr.x, ptr.y); ray.setFromCamera(v2, cam); S.uRayO.value.copy(ray.ray.origin); S.uRayD.value.copy(ray.ray.direction); } else S.uRayO.value.y -= dt * 40;
    swap(k); gl.render(scene, cam);
    // Frames running long: soften the reflection first, then the picture, but never below a sharp minimum.
    if (++seen > 40 && raw < 200) { slow = slow * .95 + raw * .05; if (slow > 20 && (mirror > .25 || ratio > floor)) { if (mirror > .25) mirror = .25; else ratio = Math.max(floor, ratio * .8); slow = 14; seen = 0; size(); } }
  }
  function swap(k) {
    for (const f of films) {
      const near = Math.abs(k - f.stop) < .4 && !(small && moving); // a phone cannot spare the time to load video frames mid-flight
      if (near && f.v.paused && !reduced) f.v.play().catch(() => {}); else if (!near && !f.v.paused) f.v.pause();
      if (f.v.readyState > 2 && !reduced) { f.m.material.uniforms.uMap.value = f.t; f.m.material.uniforms.uVideo.value = 1; }
    }
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.add('flat'); });
  requestAnimationFrame(t => { last = t; frame(t); root.classList.add('ready'); });
  return { wake, stats: () => ({ ratio, ms: slow, calls: gl.info.render.calls, tris: gl.info.render.triangles, N }) };
}
if (world) window.portfolio = world;
