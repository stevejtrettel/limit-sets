/**
 * schwartz-pappus-gallery — the Pappus representations of the modular group
 * and the Anosov representations just inside the Barbot component.
 *
 * Group: the index-2 subgroup Z/3 ∗ Z/3 = ⟨r₁, r₂⟩ of the modular group, with
 * Schwartz's matrices (src/examples/projective/schwartz-pappus). (c, d) fixes
 * the Pappus representation; b ≥ 1 moves along the duality curve γ_{c,d}
 * (a solved from ψ(a, b, c, d) = 0), r₂ ↦ Σ(a,b)⁻¹ r₂ Σ(a,b).
 *
 * What happens at the boundary (checked numerically here, not just quoted):
 * at b = 1 the product r₁r₂ has eigenvalues (−1, −1, 1) with a 2×2 Jordan
 * block, a parabolic, as it is in the modular group itself. The limit set is
 * then a closed curve: every parabolic fixed point is where two arcs meet.
 * For any b > 1 the trace of r₁r₂ drops below −1, its eigenvalues split into
 * (λ, 1, 1/λ) with λ real, the element is loxodromic, the representation of
 * this virtually free group is Anosov, and its limit set is a Cantor set: each
 * cusp opens into a gap. So the slider shows a curve shattering, fastest right
 * next to b = 1; by b ≈ 1.5 the set is a small dust.
 *
 * Picture. These curves sit near a projective line L (the Barbot component
 * deforms SL(2,R) ⊕ 1, whose limit set is a line), so no affine chart holds
 * them — the Pappus curve comes within about half a degree of every line of
 * RP². Instead the picture is RP² minus one point (the pole m of L) drawn as
 * a Möbius band: horizontal = angle θ ∈ [0, π) around m, vertical = angular
 * height above L. The two ends are glued with a flip (θ = π, h ↔ θ = 0, −h),
 * and a short stretch past each end is drawn faded so the gluing can be read.
 * m is the least-squares normal of the Pappus curve; the seam is put at the
 * parabolic fixed point of r₁r₂, so once b > 1 it sits in an open gap.
 */
import * as THREE from 'three';

import { pappusRep } from '@/examples/projective/schwartz-pappus/recipe';

import { addBar, addRange, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import { Stage, inkPointsMaterial } from '../_gallery/stage';
import { sampleLimitSet, type V3 } from './curve';
import { matMul } from '@/core/matrix';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (params.has(k) && Number.isFinite(Number(params.get(k))) ? Number(params.get(k)) : d);

const C = num('c', 0.2), D = num('d', 0.4);
const B_MAX = 1.6;
/** slider t ∈ [0,1] → b; quadratic so the first, fastest stretch gets room */
const bOf = (t: number): number => 1 + (B_MAX - 1) * t * t;
const tOf = (b: number): number => Math.sqrt(Math.max(0, (b - 1) / (B_MAX - 1)));

installHouseStyle(LOOK);

const stage = new Stage({ background: P.bg, fov: 30, flat: true });
const material = inkPointsMaterial({ paper: new THREE.Color(P.bg), size: 1.6, fog: 0, pixelRatio: stage.renderer.getPixelRatio() });

/** The band's frame: m = normal of the Pappus curve's best-fit plane; u = the
 *  parabolic fixed point of r₁r₂ at b = 1, made orthogonal to m; w = m × u. */
const FRAME = (() => {
  const { generators: [g1, g2] } = pappusRep(C, D, 1);
  const s = sampleLimitSet(g1, g2, 0.01);
  const M = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < s.count; i++) for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) M[3 * a + c] += s.vecs[3 * i + a] * s.vecs[3 * i + c];
  const tr = M[0] + M[4] + M[8];
  // smallest eigenvector of M = top eigenvector of tr·I − M
  let m: V3 = [1, 0.3, 0.2];
  for (let k = 0; k < 300; k++) {
    const x: V3 = [0, 1, 2].map((a) => (tr * (a === 0 ? m[0] : a === 1 ? m[1] : m[2])) - (M[3 * a] * m[0] + M[3 * a + 1] * m[1] + M[3 * a + 2] * m[2])) as V3;
    const n = Math.hypot(...x); m = [x[0] / n, x[1] / n, x[2] / n];
  }
  // parabolic fixed point: kernel of r₁r₂ + λI where r₁r₂ is scaled to det 1 (λ = 1, the −1 eigenvalue)
  const p = matMul(g1, g2);
  const det = p[0] * (p[4] * p[8] - p[5] * p[7]) - p[1] * (p[3] * p[8] - p[5] * p[6]) + p[2] * (p[3] * p[7] - p[4] * p[6]);
  const k = 1 / Math.cbrt(det);
  const r0: V3 = [p[0] * k + 1, p[1] * k, p[2] * k], r1: V3 = [p[3] * k, p[4] * k + 1, p[5] * k];
  let u: V3 = [r0[1] * r1[2] - r0[2] * r1[1], r0[2] * r1[0] - r0[0] * r1[2], r0[0] * r1[1] - r0[1] * r1[0]];
  const um = u[0] * m[0] + u[1] * m[1] + u[2] * m[2];
  u = [u[0] - um * m[0], u[1] - um * m[1], u[2] - um * m[2]];
  const un = Math.hypot(...u); u = [u[0] / un, u[1] / un, u[2] / un];
  const w: V3 = [m[1] * u[2] - m[2] * u[1], m[2] * u[0] - m[0] * u[2], m[0] * u[1] - m[1] * u[0]];
  return { m, u, w };
})();
/** overlap drawn past each end of the band, radians */
const OVER = 0.22;

/** four inks by first letter: r₁, r₁² (blue pair) and r₂, r₂² (rust pair) */
const INKS = LOOK === 'dark'
  ? [oklchLinear(0.74, 0.15, 250), oklchLinear(0.6, 0.17, 262), oklchLinear(0.76, 0.15, 45), oklchLinear(0.64, 0.17, 30)]
  : [oklchLinear(0.42, 0.17, 255), oklchLinear(0.58, 0.17, 240), oklchLinear(0.5, 0.18, 35), oklchLinear(0.66, 0.16, 55)];
const PAPER = new THREE.Color(P.bg);
const fade = (c: [number, number, number]): [number, number, number] => [c[0] + (PAPER.r - c[0]) * 0.7, c[1] + (PAPER.g - c[1]) * 0.7, c[2] + (PAPER.b - c[2]) * 0.7];
const FADED = INKS.map(fade);

/** portrait screens: the band runs vertically */
let portrait = window.innerWidth < window.innerHeight;

const geom = new THREE.BufferGeometry();
const points = new THREE.Points(geom, material);
points.frustumCulled = false;
stage.scene.add(points);

// the seam: faint marks at θ = 0 and θ = π
const seams = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: P.border }));
stage.scene.add(seams);
function drawSeams(): void {
  const H = 0.5, X = Math.PI / 2;
  const pts = [[-X, -H], [-X, H], [X, -H], [X, H]].map(([x, y]) => (portrait ? [y, -x, 0] : [x, y, 0])).flat();
  seams.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
}

function rebuild(b: number, target: number): void {
  const { generators: [g1, g2] } = pappusRep(C, D, b);
  // pick the sampling scale so the point count lands near the budget
  // Pick the sampling scale so the point count lands near the budget: a cheap
  // coarse pass, then extrapolate (count ~ eps^-1.6 on the curve, ~eps^-1 on
  // the dust). If the cap still cuts the DFS short, back off and retry, so we
  // never draw a truncated half-picture.
  const PROBE = 0.012, cap = Math.round(target * 1.6);
  const s0 = sampleLimitSet(g1, g2, PROBE, 80, cap);
  let eps = Math.max(2e-5, PROBE * Math.pow(s0.count / target, 1 / (b < 1.02 ? 1.6 : 1.1)));
  let s = sampleLimitSet(g1, g2, eps, 80, cap);
  while (s.count >= cap && eps < PROBE) { eps *= 1.6; s = sampleLimitSet(g1, g2, eps, 80, cap); }
  const pos = new Float32Array(s.count * 3 * 2), col = new Float32Array(s.count * 3 * 2);
  const { m, u, w } = FRAME;
  let n = 0;
  const put = (x: number, y: number, c: [number, number, number]): void => {
    if (portrait) { pos[3 * n] = y; pos[3 * n + 1] = -x; } else { pos[3 * n] = x; pos[3 * n + 1] = y; }
    col.set(c, 3 * n); n++;
  };
  for (let i = 0; i < s.count; i++) {
    const x = s.vecs[3 * i], y = s.vecs[3 * i + 1], z = s.vecs[3 * i + 2];
    let h = Math.asin(Math.max(-1, Math.min(1, m[0] * x + m[1] * y + m[2] * z)));
    let th = Math.atan2(w[0] * x + w[1] * y + w[2] * z, u[0] * x + u[1] * y + u[2] * z);
    if (th < 0) { th += Math.PI; h = -h; }   // [v] = [−v]
    const X = th - Math.PI / 2;
    put(X, h, INKS[s.first[i]]);
    // the faded overlap past the seam: the same point seen across the glue
    if (th < OVER) put(X + Math.PI, -h, FADED[s.first[i]]);
    else if (th > Math.PI - OVER) put(X - Math.PI, -h, FADED[s.first[i]]);
  }
  geom.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, 3 * n), 3));
  geom.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, 3 * n), 3));
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
const play = el('button', 'g-play', '❚❚');
play.title = 'play the sweep';
bar.appendChild(play);
bar.appendChild(el('span', 'g-label', 'b'));
const START = params.has('b') ? tOf(num('b', 1)) : 0;
const range = addRange(bar, 0, 1, 0.001, START);
const readout = el('span', 'g-readout');
bar.appendChild(readout);
const pappus = el('button', 'g-chip', 'Pappus');
pappus.title = 'back to b = 1';
bar.appendChild(pappus);

let t = START;
function showReadout(): void {
  const b = bOf(t);
  readout.textContent = b < 1.00005 ? 'b = 1 · Pappus' : `b = ${b.toFixed(b < 1.01 ? 4 : 3)} · Anosov`;
  pappus.classList.toggle('on', b < 1.00005);
}

const LIVE = 14_000, FULL = 180_000;
let pending = 0;
function setT(next: number, live: boolean): void {
  t = Math.max(0, Math.min(1, next));
  showReadout();
  rebuild(bOf(t), live ? LIVE : FULL);
  clearTimeout(pending);
  if (live) pending = window.setTimeout(() => rebuild(bOf(t), FULL), 200);
}

let playing = !params.has('b'), phase = 0, last = performance.now(), hold = 2.5;
function stopPlay(): void { playing = false; play.textContent = '▶'; }
if (!playing) play.textContent = '▶';
range.addEventListener('input', () => { stopPlay(); setT(Number(range.value), true); });
pappus.addEventListener('click', () => { stopPlay(); range.value = '0'; setT(0, false); });
play.addEventListener('click', () => {
  playing = !playing;
  play.textContent = playing ? '❚❚' : '▶';
  phase = Math.acos(1 - 2 * Math.min(1, t / 0.75));
  last = performance.now();
});
stage.controls.addEventListener('start', stopPlay);
stage.frame(() => {
  if (!playing) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (hold > 0) { hold -= dt; return; }   // rest on the Pappus curve first
  phase += dt * (2 * Math.PI / 22);       // 22 s there and back
  const next = 0.75 * 0.5 * (1 - Math.cos(phase));
  range.value = String(next);
  setT(next, true);
});

// ── go ──────────────────────────────────────────────────────────────────────

function fit(): void {
  const k = Math.tan((stage.camera.fov * Math.PI) / 360);
  const W = Math.PI / 2 + OVER + 0.05, H = 0.5;   // half extents of the band
  const [hw, hh] = portrait ? [H, W] : [W, H];
  const dist = Math.max(hh / (k * 0.62), hw / (k * stage.camera.aspect * 0.94));
  const dy = portrait ? 0.05 * hh : -0.02;
  stage.camera.position.set(0, dy, dist);
  stage.controls.target.set(0, dy, 0);
  material.uniforms.uRefDepth.value = dist;
}
fit();
window.addEventListener('resize', () => {
  const p = window.innerWidth < window.innerHeight;
  if (p !== portrait) { portrait = p; drawSeams(); rebuild(bOf(t), FULL); }
  fit();
});
drawSeams();
showReadout();
setT(t, false);
stage.start();
