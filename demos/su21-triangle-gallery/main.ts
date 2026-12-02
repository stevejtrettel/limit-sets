/**
 * su21-triangle-gallery — gallery demo: the (4,4,4) complex hyperbolic
 * triangle groups, swept by the mirror phase φ. Made for Rich Schwartz.
 *
 * Three complex reflections ι₁, ι₂, ι₃ in SU(2,1) whose mirrors meet pairwise
 * at angle π/4 inside CH². Up to conjugacy the only modulus is the phase
 * φ = arg⟨c₁,c₂⟩⟨c₂,c₃⟩⟨c₃,c₁⟩ of the mirror normals. At φ = π the group
 * preserves a totally real plane: it is the real (4,4,4) reflection group of
 * H², and its limit set is an R-circle. As φ grows the word W = ι₁ι₂ι₁ι₃ (a
 * loxodromic in the real group) loses translation length; at φ* ≈ 5.07375 its
 * trace reaches 3 and it becomes unipotent parabolic, and past φ* it is
 * elliptic — generically of infinite order, so the group is not discrete
 * there. The slider runs π … φ* and stops. Schwartz proved the group at φ* is
 * discrete ("Real hyperbolic on the outside, complex hyperbolic on the
 * inside", 2003); that the whole family π ≤ φ ≤ φ* is discrete and faithful is
 * his conjecture, consistent with what we check numerically (no
 * infinite-order elliptic among the 251 cyclic word classes of length ≤ 10).
 * φ and 2π − φ give complex-conjugate groups (mirror-image limit sets), so
 * only one side is shown.
 *
 * Limit set: refined images of a fundamental piece (limitCurve.ts) — every
 * element is visited once, through the real triangle tiling at φ = π, and
 * descended until its image is small. Picture: S³ ⊂ C², stereographic from
 * w = (i, 0), as in ch2-ideal-triangle; the φ = π circle is the unit circle
 * of the horizontal plane (drawn faintly). Colour: each point is coloured by
 * the angle of its partner on the round circle (same word at φ = π) — the
 * boundary map.
 */
import * as THREE from 'three';

import { findParabolicPhase } from '@/examples/complex-hyperbolic/triangleGroup';

import { sampleCurveBudget } from './limitCurve';
import { fuchsianTriangle, triangleData } from './triangle';

import { addBar, addRange, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import { Stage, inkPointsMaterial } from '../_gallery/stage';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);

const ORDERS = [4, 4, 4] as const;
const PHI_STAR = findParabolicPhase(ORDERS) ?? 5.0737528;
const FUCHSIAN = fuchsianTriangle(ORDERS);
const phaseOf = (f: number): number => Math.PI + f * (PHI_STAR - Math.PI);

const BUDGET_LIVE = 50_000;
const BUDGET_FULL = 420_000;

installHouseStyle(LOOK);

const stage = new Stage({ background: P.bg, fov: 30, drift: 0.6 });
const material = inkPointsMaterial({ paper: new THREE.Color(P.bg), size: 1.7, fog: 0.62, pixelRatio: stage.renderer.getPixelRatio() });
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
  out[o] = x1 * k; out[o + 1] = y2 * k; out[o + 2] = -x2 * k;
  return true;
}
const angleOf = (p: Float32Array): number => Math.atan2(-p[2], p[0]);

function inks(f: number): [[number, number, number], [number, number, number]] {
  const hue = 245 + 125 * f;
  const L = LOOK === 'dark' ? 0.72 : 0.42;
  return [oklchLinear(L, 0.17, hue), oklchLinear(L + (LOOK === 'dark' ? -0.12 : 0.2), 0.19, hue + 55)];
}

const geom = new THREE.BufferGeometry();
const points = new THREE.Points(geom, material);
points.frustumCulled = false;
const group = new THREE.Group();
group.add(points);
stage.scene.add(group);
let scaleTarget = 1;
stage.frame(() => { const s = group.scale.x + (scaleTarget - group.scale.x) * 0.12; group.scale.setScalar(s); });

{
  const n = 256, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const t = (2 * Math.PI * i) / n; pos[3 * i] = Math.cos(t); pos[3 * i + 2] = -Math.sin(t); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  group.add(new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: P.border, transparent: true, opacity: LOOK === 'dark' ? 0.6 : 1 })));
}

function rebuild(f: number, budget: number): void {
  const c = sampleCurveBudget(triangleData(ORDERS, phaseOf(f), FUCHSIAN), embed, angleOf, budget);
  const kept = c.count;
  const pos = c.pos.subarray(0, kept * 3);
  const col = new Float32Array(kept * 3);
  const [a, b] = inks(f);
  for (let i = 0; i < kept; i++) {
    const t = 0.5 - 0.5 * Math.cos(c.angle[i]);
    col[i * 3] = a[0] + (b[0] - a[0]) * t;
    col[i * 3 + 1] = a[1] + (b[1] - a[1]) * t;
    col[i * 3 + 2] = a[2] + (b[2] - a[2]) * t;
  }
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geom.setDrawRange(0, kept);
  const step = Math.max(1, Math.floor(kept / 4000)), radii: number[] = [];
  for (let i = 0; i < kept; i += step) radii.push(Math.hypot(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]));
  radii.sort((x, y) => x - y);
  const r97 = radii[Math.floor(radii.length * 0.97)] ?? 1;
  scaleTarget = Math.min(1, 1.2 / r97);
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
const play = el('button', 'g-play', '▶');
play.title = 'sweep the phase';
bar.appendChild(play);
bar.appendChild(el('span', 'g-label', 'mirror phase'));
const START = params.has('f') ? Number(params.get('f')) : 0.9;
const range = addRange(bar, 0, 1, 0.001, START);
const readout = el('span', 'g-readout');
bar.appendChild(readout);
const crit = el('button', 'g-chip', 'φ*');
crit.title = 'jump to φ*, where ι₁ι₂ι₁ι₃ becomes parabolic';
bar.appendChild(crit);

const foot = el('div', 'g-foot');
document.body.appendChild(foot);

let f = START;
function showReadout(): void {
  const atStar = f >= 0.9995;
  readout.textContent = atStar ? 'φ = φ*' : f <= 0.0005 ? 'φ = π' : `φ = ${phaseOf(f).toFixed(3)}`;
  crit.classList.toggle('on', atStar);
  foot.textContent = atStar
    ? `φ* ≈ ${PHI_STAR.toFixed(5)}: here ι₁ι₂ι₁ι₃ is parabolic; past it, elliptic and the group is not discrete`
    : f <= 0.0005 ? 'φ = π: the real (4,4,4) reflection group, limit set an R-circle'
      : `φ* ≈ ${PHI_STAR.toFixed(5)}, where ι₁ι₂ι₁ι₃ becomes parabolic`;
}

let pending = 0;
function setF(next: number, live: boolean): void {
  f = Math.min(1, Math.max(0, next));
  showReadout();
  rebuild(f, live ? BUDGET_LIVE : BUDGET_FULL);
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
  let next = f + dir * dt / 9;
  if (next >= 1) { next = 1; dir = -1; }
  if (next <= 0) { next = 0; dir = 1; }
  range.value = String(next);
  f = next; showReadout();
  rebuild(f, BUDGET_LIVE);
  clearTimeout(pending);
  pending = window.setTimeout(() => rebuild(f, BUDGET_FULL), 250);
});

// ── go ──────────────────────────────────────────────────────────────────────

// far enough that a radius-1.5 curve fits the narrower of the two view angles
const aspect = window.innerWidth / window.innerHeight;
const fitDist = 1.5 / (Math.tan((15 * Math.PI) / 180) * Math.min(1, aspect));
stage.camera.position.set(0, 2.6, 6.2).setLength(Math.max(6.0, fitDist));
stage.controls.target.set(0, -0.18, 0);
showReadout();
setF(f, false);
group.scale.setScalar(scaleTarget);
stage.start();
