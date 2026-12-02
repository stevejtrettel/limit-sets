/**
 * ch2-ideal-triangle — gallery demo: the Goldman–Parker ideal triangle groups.
 *
 * Three points on ∂CH² = S³ with Cartan angular invariant A span three complex
 * geodesics; the complex reflections in them generate an ideal triangle group
 * ρ_A. At A = 0 the group is R-Fuchsian and its limit set is an R-circle. As A
 * grows the limit set leaves every totally real plane and wrinkles into a
 * fractal knot in S³; Schwartz proved ρ_A is discrete exactly up to
 * A* = arctan√(125/3), where ι₁ι₂ι₃ becomes parabolic. The slider runs 0 … A*
 * and stops there: past A* the group is not discrete, so there is no limit set
 * to draw.
 *
 * Picture: S³ ⊂ C², stereographic projection from w = (i, 0) — chosen because
 * it stays far from every limit set in the family, so the curve stays compact.
 * The A = 0 circle lands on the unit circle of the xy-plane (drawn faintly for
 * reference).
 *
 * Colour along the curve: every orbit point g·ξ_A is coloured by the angle of
 * the corresponding point g·ξ_0 on the round circle (same word, A = 0) — the
 * boundary map between the two limit sets, which is what conjugates the
 * actions. So the colour is a parametrization of the circle carried along by
 * the deformation, and the pair of inks itself drifts with A.
 */
import * as THREE from 'three';

import { idealTrianglePoints, idealTriangleReflections, GP_CRITICAL_A } from '@/examples/complex-hyperbolic/recipe';

import { sampleCurveBudget } from './limitCurve';

import { addBar, addRange, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import { Stage, inkPointsMaterial } from '../_gallery/stage';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);

const BUDGET_LIVE = 50_000;   // points while dragging
const BUDGET_FULL = 450_000;  // points at rest

installHouseStyle(LOOK);

const stage = new Stage({ background: P.bg, fov: 30, drift: 0.6 });
const material = inkPointsMaterial({ paper: new THREE.Color(P.bg), size: 1.7, fog: 0.62, pixelRatio: stage.renderer.getPixelRatio() });
// depth cue follows the camera: fade starts just in front of the target and is
// full ~1.4 units behind it (in the curve's own, scaled, units)
stage.frame(() => {
  const d = stage.camera.position.distanceTo(stage.controls.target);
  const u = material.uniforms;
  u.uRefDepth.value = d;
  u.uFogNear.value = d - 1.0 * group.scale.x;
  u.uFogFar.value = d + 1.4 * group.scale.x;
});

// ── geometry ────────────────────────────────────────────────────────────────

/** Null vector in C³ → S³ ⊂ C² → R³, stereographic from w = (i, 0). */
function embed(v: Float64Array, off: number, out: Float32Array, o: number): boolean {
  const z3r = v[off + 4], z3i = v[off + 5];
  const d = z3r * z3r + z3i * z3i;
  if (d < 1e-18) return false;
  const x1 = (v[off] * z3r + v[off + 1] * z3i) / d, y1 = (v[off + 1] * z3r - v[off] * z3i) / d;
  const x2 = (v[off + 2] * z3r + v[off + 3] * z3i) / d, y2 = (v[off + 3] * z3r - v[off + 2] * z3i) / d;
  const r = Math.hypot(x1, y1, x2, y2);
  const den = r - y1;
  if (den < 1e-7 * r) return false;
  const k = 1 / den;
  // (x₁, x₂, y₂): the A = 0 circle is the unit circle in the xy-plane; three's y is up,
  // so lay that plane horizontally (x, z) and let y₂ be height.
  out[o] = x1 * k; out[o + 1] = y2 * k; out[o + 2] = -x2 * k;
  return true;
}

const V0 = idealTrianglePoints(0);
const R0 = idealTriangleReflections(...V0);
/** Angle on the round (A = 0) circle, which lies in the horizontal xz-plane. */
const angleOf = (p: Float32Array): number => Math.atan2(-p[2], p[0]);

/** The two inks for invariant f = A/A*: steel blue at the R-Fuchsian end, deep rose at A*. */
function inks(f: number): [[number, number, number], [number, number, number]] {
  const hue = 245 + 125 * f;
  const L = LOOK === 'dark' ? 0.72 : 0.42;
  return [oklchLinear(L, 0.17, hue), oklchLinear(L + (LOOK === 'dark' ? -0.12 : 0.2), 0.19, hue + 55)];
}

const geom = new THREE.BufferGeometry();
const points = new THREE.Points(geom, material);
points.frustumCulled = false;
// points + reference circle share one group, which is scaled to keep the
// whole curve in frame as it grows (near A* it reaches well outside the circle)
const group = new THREE.Group();
group.add(points);
stage.scene.add(group);
let scaleTarget = 1;
stage.frame(() => { const s = group.scale.x + (scaleTarget - group.scale.x) * 0.12; group.scale.setScalar(s); });

// faint reference: the A = 0 limit set, the unit circle
{
  const n = 256, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const t = (2 * Math.PI * i) / n; pos[3 * i] = Math.cos(t); pos[3 * i + 2] = -Math.sin(t); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const line = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: P.border, transparent: true, opacity: LOOK === 'dark' ? 0.6 : 1 }));
  group.add(line);
}

function rebuild(f: number, budget: number): void {
  const V = idealTrianglePoints(f * GP_CRITICAL_A);
  const c = sampleCurveBudget(idealTriangleReflections(...V), V, R0, V0, embed, angleOf, budget);
  const pos = c.pos.subarray(0, c.count * 3);
  const col = new Float32Array(c.count * 3);
  const [a, b] = inks(f);
  const kept = c.count;
  for (let i = 0; i < kept; i++) {
    const t = 0.5 - 0.5 * Math.cos(c.angle[i]);   // cyclic a → b → a around the circle
    col[i * 3] = a[0] + (b[0] - a[0]) * t;
    col[i * 3 + 1] = a[1] + (b[1] - a[1]) * t;
    col[i * 3 + 2] = a[2] + (b[2] - a[2]) * t;
  }
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geom.setDrawRange(0, kept);
  // 97th-percentile radius of a subsample → frame scale
  const step = Math.max(1, Math.floor(kept / 4000)), radii: number[] = [];
  for (let i = 0; i < kept; i += step) radii.push(Math.hypot(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]));
  radii.sort((x, y) => x - y);
  const r97 = radii[Math.floor(radii.length * 0.97)] ?? 1;
  scaleTarget = Math.min(1, 1.2 / r97);
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
const play = el('button', 'g-play', '▶');
play.title = 'sweep the invariant';
bar.appendChild(play);
bar.appendChild(el('span', 'g-label', 'Cartan invariant'));
const START = params.has('A') ? Number(params.get('A')) : 0.93;
const range = addRange(bar, 0, 1, 0.001, START);
const readout = el('span', 'g-readout');
bar.appendChild(readout);
const crit = el('button', 'g-chip', 'A*');
crit.title = 'jump to the critical invariant';
bar.appendChild(crit);

let f = START;
function showReadout(): void {
  readout.textContent = f >= 0.9995 ? 'A = A*' : f <= 0.0005 ? 'A = 0' : `A = ${f.toFixed(2)} A*`;
  crit.classList.toggle('on', f >= 0.9995);
}

let pending = 0;
function setF(next: number, live: boolean): void {
  f = Math.min(1, Math.max(0, next));
  showReadout();
  rebuild(f, live ? BUDGET_LIVE : BUDGET_FULL);
  // settle to full depth once the hand stops
  clearTimeout(pending);
  if (live) pending = window.setTimeout(() => rebuild(f, BUDGET_FULL), 180);
}

range.addEventListener('input', () => { stopPlay(); setF(Number(range.value), true); });
crit.addEventListener('click', () => { stopPlay(); range.value = '1'; setF(1, false); });

let playing = false, dir = 1, last = 0;
function stopPlay(): void { playing = false; play.textContent = '▶'; }
play.addEventListener('click', () => {
  playing = !playing;
  play.textContent = playing ? '❚❚' : '▶';
  if (playing && f >= 0.999) dir = -1;
  if (playing && f <= 0.001) dir = 1;
  last = performance.now();
});
stage.frame(() => {
  if (!playing) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  let next = f + dir * dt / 9;     // ~9 s end to end
  if (next >= 1) { next = 1; dir = -1; }
  if (next <= 0) { next = 0; dir = 1; }
  range.value = String(next);
  f = next; showReadout();
  rebuild(f, BUDGET_LIVE);
  clearTimeout(pending);
  pending = window.setTimeout(() => rebuild(f, BUDGET_FULL), 250);
});

// ── go ──────────────────────────────────────────────────────────────────────

const narrow = window.innerWidth < 640;
stage.camera.position.set(0, 2.6, 6.2).setLength(narrow ? 9.0 : 6.0);
stage.controls.target.set(0, -0.18, 0);
showReadout();
setF(f, false);
group.scale.setScalar(scaleTarget);
stage.start();
