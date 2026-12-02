/**
 * kleinian-recipe — gallery demo: two-generator Kleinian limit sets from
 * Grandma's recipe, drawn by Igor Zdrowowicz's mod-λ reducer (fragment shader,
 * copied with credit into kleinian.glsl).
 *
 * The recipe (Indra's Pearls, ch. 6) builds generators A, B ∈ SL(2,C) with
 * prescribed traces tr A, tr B and commutator trace −2 (a once-punctured torus
 * group). With both traces real and > 2 the group is Fuchsian and the limit
 * set is a circle; nudging the traces off the real line gives quasi-Fuchsian
 * groups, whose limit sets are quasicircles; pushing further toward the
 * boundary of the quasi-Fuchsian locus the curve pinches and degenerates.
 *
 * Note the recipe's convention: tr AB is solved from the Markov-type relation,
 * so real tr A, tr B give a FUCHSIAN group only when tr A²·tr B² ≥ 4(tr A² + tr B²)
 * (e.g. 3, 3); real traces below that (e.g. 2.4, 3) give a complex tr AB and a
 * genuinely quasi-Fuchsian group. The pad therefore marks only the real axis.
 *
 * Checked: with ?check=1 the plain word orbit lands on the shader's curve at
 * every preset below and at a spread of interior points (1.87±0.1i, 2.2+0.3i,
 * 2.5+0.6i, 3+i with tr B = 3). Far outside the discreteness locus (e.g. real
 * tr A < 2) the group is not discrete and the reducer's picture means nothing.
 *
 * The inset pad is the trace plane: drag the two points. Drag the picture to
 * pan, wheel/pinch to zoom.
 *
 * URL: ?tA=re,im&tB=re,im to set the traces; ?check=1 overlays a plain word
 * orbit (recipe.ts, same group, no shader heuristics) in red, to see where the
 * reducer's picture can be trusted.
 */
import * as THREE from 'three';

import { addBar, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import FRAG from './kleinian.glsl?raw';
import { orbitSample } from './recipe';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);
const pair = (k: string, d: [number, number]): [number, number] => {
  const v = params.get(k)?.split(',').map(Number);
  return v && v.length === 2 && v.every(Number.isFinite) ? [v[0], v[1]] : d;
};

installHouseStyle(LOOK);

// ── renderer: one full-screen quad ──────────────────────────────────────────

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
const DPR = Math.min(window.devicePixelRatio, 2);
renderer.setPixelRatio(DPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.style.cursor = 'grab';
document.body.appendChild(renderer.domElement);

const START_A = pair('tA', [1.924781, -0.047529]);
const START_B = pair('tB', [2.0, 0.0]);
const uniforms = {
  u_traceA: { value: new THREE.Vector2(...START_A) },
  u_traceB: { value: new THREE.Vector2(...START_B) },
  u_zoom: { value: Number(params.get('zoom') ?? 2.7 / Math.min(1, window.innerWidth / window.innerHeight)) },
  u_center: { value: new THREE.Vector2(...pair('center', [0, window.innerWidth < 640 ? -0.32 : 0])) },
  u_tileSize: { value: 1.0 },
  iResolution: { value: new THREE.Vector2() },
  u_ink: { value: new THREE.Color() },
  u_halo: { value: new THREE.Color() },
  u_paper: { value: new THREE.Color(P.bg) },
  u_thicknessPx: { value: 0.75 },
  u_pixelRatio: { value: DPR },
};
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms,
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: FRAG,
}));
scene.add(quad);

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  uniforms.iResolution.value.set(window.innerWidth * DPR, window.innerHeight * DPR);
  dirty = true;
}
let dirty = true;
window.addEventListener('resize', resize);

/** Inks follow the traces: the hue turns with arg of the (tr A · tr B) offset from
 *  the real axis, so the Fuchsian line is steel blue and the two sides of it
 *  (complex-conjugate groups, mirror-image limit sets) go to plum and teal. */
function setInks(): void {
  const a = uniforms.u_traceA.value, b = uniforms.u_traceB.value;
  const lean = Math.tanh(1.6 * (a.y + b.y));      // −1 … 1
  const hue = 250 + 55 * lean;
  const dark = LOOK === 'dark';
  const ink = oklchLinear(dark ? 0.86 : 0.33, 0.15, hue);
  const halo = oklchLinear(dark ? 0.35 : 0.86, 0.07, hue + 20);
  uniforms.u_ink.value.setRGB(ink[0], ink[1], ink[2], THREE.LinearSRGBColorSpace);
  uniforms.u_halo.value.setRGB(halo[0], halo[1], halo[2], THREE.LinearSRGBColorSpace);
}

// ── pan / zoom on the picture ───────────────────────────────────────────────

const pointers = new Map<number, { x: number; y: number }>();
let pinch0 = 0, zoom0 = 1;
renderer.domElement.addEventListener('pointerdown', (e) => {
  renderer.domElement.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  renderer.domElement.style.cursor = 'grabbing';
  stopDrift();
  if (pointers.size === 2) {
    const [p, q] = [...pointers.values()];
    pinch0 = Math.hypot(p.x - q.x, p.y - q.y); zoom0 = uniforms.u_zoom.value;
  }
});
renderer.domElement.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  if (pointers.size === 1) {
    const k = uniforms.u_zoom.value / window.innerHeight;
    uniforms.u_center.value.x -= (e.clientX - prev.x) * k;
    uniforms.u_center.value.y += (e.clientY - prev.y) * k;
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [p, q] = [...pointers.values()];
    uniforms.u_zoom.value = Math.min(12, Math.max(0.02, zoom0 * pinch0 / Math.max(1, Math.hypot(p.x - q.x, p.y - q.y))));
  }
  dirty = true;
});
const up = (e: PointerEvent): void => { pointers.delete(e.pointerId); renderer.domElement.style.cursor = 'grab'; };
renderer.domElement.addEventListener('pointerup', up);
renderer.domElement.addEventListener('pointercancel', up);
renderer.domElement.addEventListener('wheel', (e) => {
  e.preventDefault();
  stopDrift();
  // zoom about the cursor
  const f = Math.exp(e.deltaY * 0.0015);
  const z = uniforms.u_zoom.value, c = uniforms.u_center.value;
  const sx = (e.clientX - window.innerWidth / 2) / window.innerHeight, sy = -(e.clientY - window.innerHeight / 2) / window.innerHeight;
  const nz = Math.min(12, Math.max(0.02, z * f));
  c.x += sx * (z - nz); c.y += sy * (z - nz);
  uniforms.u_zoom.value = nz;
  dirty = true;
}, { passive: false });

// ── the trace pad ───────────────────────────────────────────────────────────

const narrow = window.innerWidth < 640;
const PAD = { w: narrow ? 168 : 230, h: narrow ? 140 : 190, re: [1.5, 3.5] as [number, number] };
const imSpan = ((PAD.re[1] - PAD.re[0]) * PAD.h) / PAD.w;
const card = el('div', 'g-card');
Object.assign(card.style, {
  position: 'fixed', left: narrow ? '16px' : '28px', bottom: narrow ? '136px' : '28px',
  borderRadius: '14px', padding: '0', overflow: 'hidden', touchAction: 'none',
});
const pad = document.createElement('canvas');
pad.width = PAD.w * DPR; pad.height = PAD.h * DPR;
pad.style.width = `${PAD.w}px`; pad.style.height = `${PAD.h}px`; pad.style.display = 'block';
card.appendChild(pad);
document.body.appendChild(card);
const ctx = pad.getContext('2d')!;
const toPx = (re: number, im: number): [number, number] => [
  ((re - PAD.re[0]) / (PAD.re[1] - PAD.re[0])) * PAD.w,
  PAD.h / 2 - (im / imSpan) * PAD.h,
];
const fromPx = (x: number, y: number): [number, number] => [
  PAD.re[0] + (x / PAD.w) * (PAD.re[1] - PAD.re[0]),
  ((PAD.h / 2 - y) / PAD.h) * imSpan,
];

function drawPad(): void {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, PAD.w, PAD.h);
  // the real axis, with ticks at 2 and 3
  const [x0, y0] = toPx(PAD.re[0], 0), [x1] = toPx(PAD.re[1], 0);
  ctx.strokeStyle = P.border; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
  ctx.fillStyle = P.secondary;
  ctx.font = "italic 13px 'EB Garamond', Georgia, serif";
  for (const t of [2, 3]) {
    const [xt] = toPx(t, 0);
    ctx.beginPath(); ctx.moveTo(xt, y0 - 3); ctx.lineTo(xt, y0 + 3); ctx.stroke();
    ctx.fillText(String(t), xt - 3, y0 + 16);
  }
  ctx.font = "11px 'IBM Plex Sans', sans-serif";
  ctx.fillText('trace plane', 10, 16);
  // the two traces
  const dots: [string, THREE.Vector2][] = [['A', uniforms.u_traceA.value], ['B', uniforms.u_traceB.value]];
  for (const [name, t] of dots) {
    const [x, y] = toPx(t.x, t.y);
    ctx.fillStyle = name === active ? P.accent : P.ink;
    ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = P.ink;
    ctx.font = "italic 15px 'EB Garamond', Georgia, serif";
    ctx.fillText(`tr ${name}`, x + 8, name === 'A' ? y - 6 : y + 14);
  }
}

let active: 'A' | 'B' | null = null;
function pick(e: PointerEvent): void {
  const r = pad.getBoundingClientRect();
  const [re, im] = fromPx(e.clientX - r.left, e.clientY - r.top);
  const v = active === 'A' ? uniforms.u_traceA.value : uniforms.u_traceB.value;
  v.set(Math.min(PAD.re[1], Math.max(PAD.re[0], re)), Math.max(-imSpan / 2, Math.min(imSpan / 2, im)));
  // snap onto the real axis when close, so the Fuchsian case is reachable by hand
  if (Math.abs(v.y) < 0.025) v.y = 0;
  setInks(); dirty = true; drawPad(); syncChips();
}
pad.addEventListener('pointerdown', (e) => {
  stopDrift();
  const r = pad.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  const d = (t: THREE.Vector2) => { const [px, py] = toPx(t.x, t.y); return Math.hypot(px - x, py - y); };
  active = d(uniforms.u_traceA.value) <= d(uniforms.u_traceB.value) ? 'A' : 'B';
  pad.setPointerCapture(e.pointerId);
  pick(e);
});
pad.addEventListener('pointermove', (e) => { if (active) pick(e); });
pad.addEventListener('pointerup', () => { active = null; drawPad(); });

// ── preset chips ────────────────────────────────────────────────────────────

const PRESETS: { label: string; a: [number, number]; b: [number, number] }[] = [
  { label: 'circle', a: [3, 0], b: [3, 0] },                       // Fuchsian
  { label: 'quasicircle', a: [2.2, 0.4], b: [2.2, -0.4] },
  { label: 'spirals', a: [1.91, 0.05], b: [3, 0] },
  { label: 'pinched', a: [1.924781, -0.047529], b: [2, 0] },        // B parabolic, near the boundary
  { label: 'gasket', a: [2, 0], b: [2, 0] },                        // A, B parabolic: Apollonian
];
const bar = addBar();
const chips = PRESETS.map((p) => {
  const c = el('button', 'g-chip', p.label);
  c.addEventListener('click', () => {
    stopDrift();
    uniforms.u_traceA.value.set(...p.a); uniforms.u_traceB.value.set(...p.b);
    setInks(); drawPad(); syncChips(); dirty = true;
  });
  bar.appendChild(c);
  return c;
});
function syncChips(): void {
  const a = uniforms.u_traceA.value, b = uniforms.u_traceB.value;
  PRESETS.forEach((p, i) => chips[i].classList.toggle('on',
    Math.hypot(a.x - p.a[0], a.y - p.a[1]) < 1e-3 && Math.hypot(b.x - p.b[0], b.y - p.b[1]) < 1e-3));
}

// ── drift: the camera breathes slowly in and out until the user touches anything.
// (The group is left alone: the opening group sits near the boundary of the
// discreteness locus, where moving the traces unattended is not safe.)

let drifting = !params.has('zoom');
const Z0 = uniforms.u_zoom.value;
const t0 = performance.now();
function stopDrift(): void { drifting = false; }

// ── optional orbit overlay (verification) ───────────────────────────────────

let overlay: THREE.Points | null = null;
if (params.get('check') === '1') {
  const pts = orbitSample(START_A, START_B, Number(params.get('depth') ?? 9));
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array((pts.length / 2) * 3);
  for (let i = 0; i < pts.length / 2; i++) { pos[3 * i] = pts[2 * i]; pos[3 * i + 1] = pts[2 * i + 1]; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  overlay = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff2020, size: 1.5, sizeAttenuation: false }));
  drifting = false;
}
const overlayScene = new THREE.Scene();
const overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
if (overlay) overlayScene.add(overlay);

// ── go ──────────────────────────────────────────────────────────────────────

resize();
setInks();
drawPad();
syncChips();
renderer.autoClear = false;
function tick(): void {
  requestAnimationFrame(tick);
  if (drifting) {
    const t = (performance.now() - t0) / 1000;
    const w = (2 * Math.PI) / 30;
    uniforms.u_zoom.value = Z0 * (1 - 0.18 * (1 - Math.cos(w * t)) / 2);
    dirty = true;
  }
  if (!dirty) return;
  dirty = false;
  renderer.clear();
  renderer.render(scene, camera);
  if (overlay) {
    const z = uniforms.u_zoom.value, c = uniforms.u_center.value, asp = window.innerWidth / window.innerHeight;
    overlayCam.left = c.x - (z * asp) / 2; overlayCam.right = c.x + (z * asp) / 2;
    overlayCam.top = c.y + z / 2; overlayCam.bottom = c.y - z / 2;
    overlayCam.updateProjectionMatrix();
    renderer.render(overlayScene, overlayCam);
  }
}
tick();
