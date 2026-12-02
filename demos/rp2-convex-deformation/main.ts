/**
 * rp2-convex-deformation — gallery demo: hyperbolic triangle groups deformed
 * through convex real projective structures.
 *
 * The Coxeter group of a hyperbolic triangle with angles π/p, π/q, π/r acts on
 * RP² by reflections r₁, r₂, r₃, built by Vinberg's construction from a
 * Cartan matrix (src/examples/projective/triangle-groups/vinberg.ts). When no
 * angle is a right angle there is one conjugation invariant,
 *   t = ½ log(a₁₂a₂₃a₃₁ / a₂₁a₃₂a₁₃),
 * and every real t gives a convex projective structure; t = 0 is the symmetric
 * Cartan matrix, where the group preserves the conic of the Tits form: the
 * Klein model, a round disk tiled by hyperbolic triangles. For t ≠ 0 the group
 * still tiles a properly convex domain Ω, but ∂Ω — the limit set — is only C¹,
 * nowhere C² (Benoist). t and −t are dual: Ω₋ₜ is the dual domain of Ωₜ.
 *
 * Picture: the affine chart z = 1 in which r₁ and r₂ are fixed Euclidean
 * reflections through the origin, so the vertex v₁₂ stays at the centre for
 * every t. The remaining freedom, a rescaling of the chart, is fixed by keeping
 * the mirror of r₃ at a fixed distance from the centre, with the scale chosen
 * so the Fuchsian disk has radius 1. Tiles are shaded by word parity; the
 * fundamental triangle is the darkest. The limit set is drawn in ink on top,
 * from a deep orbit.
 *
 * For (3,3,4) this is the same family as Steve's matrices (data.ts,
 * triangle334Matrices(d)) with t = log(√2(2d − 1)/(2 − d)); the two agree up to
 * conjugation by diag(1, 1, λ), and his D_F is (2 + 3√2)/7.
 *
 * The slider runs s ∈ [−1, 1], t = T·s with T chosen per triangle so the
 * picture stays readable. URL: ?pqr=3,4,4 (a listed triangle, any order; an
 * unlisted deformable one is drawn with its first entry at the centre), &s=0.4.
 */
import * as THREE from 'three';

import { vinbergTriangle, isDeformable, type Triple } from '@/examples/projective/triangle-groups/vinberg';
import { makeMatrixAction, asInvolutions } from '@/core/matrixAction';
import { generateOrbit } from '@/core/orbit';
import { seedFromWord } from '@/core/seed';

import { addBar, addRange, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

import { Stage } from '../_gallery/stage';
import { tile } from './tiling';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);

/** A triangle on offer: (m₁₂, m₂₃, m₃₁), the first angle at the centre, and the
 *  half-width T of its slider in t. */
interface Tri { label: string; m: Triple; T: number }
const TRIS: Tri[] = [
  { label: '(3,3,4)', m: [3, 4, 3], T: 2.0 },
  { label: '(3,3,5)', m: [3, 5, 3], T: 2.0 },
  { label: '(3,3,7)', m: [3, 7, 3], T: 2.0 },
  { label: '(3,4,4)', m: [4, 3, 4], T: 2.0 },
  { label: '(3,6,6)', m: [6, 3, 6], T: 2.0 },
  { label: '(4,4,4)', m: [4, 4, 4], T: 2.0 },
  { label: '(5,5,5)', m: [5, 5, 5], T: 2.0 },
];
const sorted = (m: readonly number[]) => [...m].sort((a, b) => a - b).join(',');

function triFromUrl(): Tri {
  const raw = params.get('pqr');
  if (!raw) return TRIS[0];
  const m = raw.split(',').map(Number);
  if (m.length !== 3 || m.some((k) => !Number.isInteger(k))) return TRIS[0];
  const hit = TRIS.find((x) => sorted(x.m) === sorted(m));
  if (hit) return hit;
  const mm: Triple = [m[0], m[1], m[2]];
  if (!isDeformable(mm)) return TRIS[0];
  const extra = { label: `(${m.join(',')})`, m: mm, T: 2.0 };
  TRIS.push(extra);
  return extra;
}

/** r₁r₃r₂ — of infinite order, so loxodromic for every t; the seed moves continuously. */
const SEED = [0, 2, 1];

installHouseStyle(LOOK);

const stage = new Stage({ background: P.bg, fov: 30, flat: true });
const lineMat = new LineMaterial({ color: 0x000000, linewidth: 1.8, worldUnits: false });
const setRes = () => lineMat.resolution.set(window.innerWidth, window.innerHeight);
setRes();
window.addEventListener('resize', setRes);

type M9 = [number, number, number, number, number, number, number, number, number];
/** Chart scale: the radius of the invariant conic at t = 0, from the Tits form.
 *  With Q(vᵢ, vⱼ) = aᵢⱼ, the Gram matrix in chart coordinates is B = V⁻ᵀAV⁻¹; it
 *  is ⟨r₁, r₂⟩-invariant, so B = diag(b, b, b₃₃) and the conic is x² + y² = −b₃₃/b. */
function fuchsianRadius(m: Triple): number {
  const G = vinbergTriangle(m, 0);
  const V = new THREE.Matrix3().set(...([0, 1, 2].flatMap((i) => G.v.map((v) => v[i])) as M9));
  const Vi = V.clone().invert();
  const A = new THREE.Matrix3().set(...(G.A.flat() as M9));
  const B = Vi.clone().transpose().multiply(A).multiply(Vi).elements;   // diagonal at 0, 4, 8
  return Math.sqrt(-B[8] / B[0]);
}

function inks(s: number) {
  const hue = 250 + 60 * s;
  const dark = LOOK === 'dark';
  return {
    even: oklchLinear(dark ? 0.25 : 0.955, 0.025, hue),
    odd: oklchLinear(dark ? 0.31 : 0.885, 0.065, hue),
    home: oklchLinear(dark ? 0.44 : 0.74, 0.12, hue),
    line: oklchLinear(dark ? 0.86 : 0.34, 0.17, hue),
  };
}

const tileGeom = new THREE.BufferGeometry();
const tiles = new THREE.Mesh(tileGeom, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
tiles.frustumCulled = false;
let curve: Line2 | null = null;
stage.scene.add(tiles);

let tri = triFromUrl();
let SCALE = 1 / fuchsianRadius(tri.m);

function rebuild(s: number, fine: boolean): void {
  const gens = vinbergTriangle(tri.m, tri.T * s).generators;
  const c = inks(s);

  const t = tile(gens, SCALE, fine ? 0.0035 : 0.009);
  const pos = new Float32Array(t.count * 9), col = new Float32Array(t.count * 9);
  for (let i = 0; i < t.count; i++) {
    const rgb = i === 0 ? c.home : t.parity[i] > 0 ? c.even : c.odd;
    for (let v = 0; v < 3; v++) {
      pos[9 * i + 3 * v] = t.tris[6 * i + 2 * v];
      pos[9 * i + 3 * v + 1] = t.tris[6 * i + 2 * v + 1];
      col.set(rgb, 9 * i + 3 * v);
    }
  }
  tileGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tileGeom.setAttribute('color', new THREE.BufferAttribute(col, 3));

  const act = makeMatrixAction(asInvolutions(gens));
  const o = generateOrbit(act, seedFromWord(act, SEED, { iters: 200 }).basepoint, fine ? 16 : 13);
  // Ω is star-shaped about v₁₂ (the origin, an interior vertex of the tiling),
  // so the limit set is drawn as the orbit sorted by angle about it.
  const pts: [number, number, number][] = [];
  for (let i = 0; i < o.count; i++) {
    const z = o.vecs[3 * i + 2];
    if (Math.abs(z) < 1e-9) continue;
    const x = (o.vecs[3 * i] / z) * SCALE, y = (o.vecs[3 * i + 1] / z) * SCALE;
    pts.push([Math.atan2(y, x), x, y]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  const flat: number[] = [];
  let lx = Infinity, ly = Infinity;
  for (const [, x, y] of pts) {
    if (Math.hypot(x - lx, y - ly) < 0.0015) continue;
    flat.push(x, y, 0.001); lx = x; ly = y;
  }
  flat.push(flat[0], flat[1], flat[2]);
  const g = new LineGeometry();
  g.setPositions(flat);
  lineMat.color.setRGB(c.line[0], c.line[1], c.line[2], THREE.LinearSRGBColorSpace);
  if (curve) { stage.scene.remove(curve); curve.geometry.dispose(); }
  curve = new Line2(g, lineMat);
  curve.frustumCulled = false;
  stage.scene.add(curve);
}

// ── controls ────────────────────────────────────────────────────────────────

const css = document.createElement('style');
css.textContent = `
  .rp-pick { -webkit-appearance: none; appearance: none; border: 0; border-radius: 999px; cursor: pointer;
    font: inherit; color: ${P.ink}; background: none; padding: 6px 20px 6px 10px; margin: 0;
    background-image: linear-gradient(45deg, transparent 50%, ${P.secondary} 50%), linear-gradient(135deg, ${P.secondary} 50%, transparent 50%);
    background-position: right 9px top 52%, right 5px top 52%; background-size: 4px 4px; background-repeat: no-repeat; }
  .rp-pick:focus-visible { outline: 1px solid ${P.accent}; }
  .rp-pick option { color: ${P.ink}; background: ${P.bg}; }
  @media (max-width: 640px) { .g-bar .g-label, .g-bar .g-sep { display: none; } .g-bar { gap: 6px; flex-wrap: nowrap; } .g-bar .g-range { width: 104px; } .g-bar .g-chip { padding: 6px 8px; } }
`;
document.head.appendChild(css);

const bar = addBar();
const play = el('button', 'g-play', '❚❚');
play.title = 'play the deformation';
bar.appendChild(play);
const pick = el('select', 'rp-pick');
pick.title = 'triangle group: angles π/p, π/q, π/r';
pick.setAttribute('aria-label', 'triangle group');
bar.appendChild(pick);
bar.appendChild(el('span', 'g-sep'));
bar.appendChild(el('span', 'g-label', 'deform'));
const START = params.has('s') ? Number(params.get('s')) : 0.5;
const range = addRange(bar, -1, 1, 0.001, START);
range.setAttribute('aria-label', 'deformation');
const fuchsian = el('button', 'g-chip', 'hyperbolic');
fuchsian.title = 'back to the round disk';
bar.appendChild(fuchsian);

for (const x of TRIS) {
  const o = document.createElement('option');
  o.value = x.label; o.textContent = x.label;
  pick.appendChild(o);
}
pick.value = tri.label;

let s = START;
let pending = 0;
function setS(next: number, live: boolean): void {
  s = Math.max(-1, Math.min(1, next));
  fuchsian.classList.toggle('on', Math.abs(s) < 0.0005);
  rebuild(s, !live);
  clearTimeout(pending);
  if (live) pending = window.setTimeout(() => rebuild(s, true), 160);
}

// Opens playing slowly (the 2D stand-in for the camera drift); any touch stops it.
const SWEEP = 0.6;
let playing = !params.has('s'), phase = Math.asin(Math.max(-1, Math.min(1, START / SWEEP))), last = performance.now();
function stopPlay(): void { playing = false; play.textContent = '▶'; }
if (!playing) play.textContent = '▶';
range.addEventListener('input', () => { stopPlay(); setS(Number(range.value), true); });
fuchsian.addEventListener('click', () => { stopPlay(); range.value = '0'; setS(0, false); });
pick.addEventListener('change', () => {
  tri = TRIS.find((x) => x.label === pick.value) ?? TRIS[0];
  SCALE = 1 / fuchsianRadius(tri.m);
  setS(s, false);
});
play.addEventListener('click', () => {
  playing = !playing;
  play.textContent = playing ? '❚❚' : '▶';
  phase = Math.asin(Math.max(-1, Math.min(1, s / SWEEP)));
  last = performance.now();
});
stage.controls.addEventListener('start', stopPlay);
stage.frame(() => {
  if (!playing) return;
  const now = performance.now();
  phase += Math.min(0.05, (now - last) / 1000) * (2 * Math.PI / 26);   // 26 s per cycle
  last = now;
  const next = SWEEP * Math.sin(phase);   // the sweep stays where the domain is still visibly curved
  range.value = String(next);
  setS(next, true);
});

// ── go ──────────────────────────────────────────────────────────────────────

// fit a disk of radius ~1.4 (the widest domain in the sweep) with room for the chrome
function fit(): void {
  const t = Math.tan((stage.camera.fov * Math.PI) / 360);
  const R = 1.4;
  const dist = Math.max(R / (t * 0.86), R / (t * stage.camera.aspect * 0.92));
  stage.camera.position.set(0, -0.08, dist);
  stage.controls.target.set(0, -0.08, 0);
}
fit();
window.addEventListener('resize', fit);
setS(s, false);
stage.start();
