/**
 * marked-boxes-gallery — Schwartz's marked-box subdivision telescoping onto
 * the Pappus curve.
 *
 * A marked box is a convex quadrilateral with a marked point on its top edge
 * and one on its bottom edge (src/examples/projective/schwartz-pappus/box.ts).
 * Pappus's theorem cuts it along a line into a top child t(M) and a bottom
 * child b(M), each again a marked box. Starting from M₀ = M_{c,d} (Schwartz's
 * initial box), depth n has 2ⁿ boxes. Every marked point lies on the Pappus
 * curve, and the arc of that curve from the top mark of M₀ to its bottom mark
 * is what the boxes close down on: following any address that keeps switching
 * between t and b, the boxes shrink to a point of the arc.
 *
 * Honest caveat, visible in the picture: along the two extreme addresses
 * t t t … and b b b … the boxes never shrink to points. tⁿ(M₀) keeps the whole
 * top edge of M₀ and flattens onto it (its lower corners run into the top
 * mark), so the union of the depth-n boxes converges to the arc together with
 * the top and bottom edges of M₀ — the tangent lines of the curve at its two
 * end marks. The deep slivers along those edges are real, not a drawing bug.
 *
 * The involution i (the source viewer's "TBD"). i swaps the top and bottom
 * labels of a box. On the subdivision it does nothing new: the Pappus points
 * of i(M) are those of M, so t(i M) = i(b M) and b(i M) = i(t M) — i conjugates
 * t to b, and the set of boxes at each depth is unchanged. Nor is i a
 * projective map of the picture: a projective map swapping the two edges
 * must fix their crossing point X, and then it carries (s, t, u, X) to
 * (a, b, c, X) only if those cross-ratios agree, which for M_{c,d} means c = d.
 * In Schwartz's Pappus group i is realised by a duality (points ↔ lines), so
 * it lives on the flag picture, not on RP² alone. So this demo draws the t/b
 * subdivision only, and says so.
 *
 * Chart: (x/(y+z), y/(y+z)), in which M₀ is the rectangle [−1,1] × [0,1] with
 * marks at (c, 1) and (d, 0) (as in the source viewer).
 */
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';

import {
  initialBox, pappusChildren, CORNER_IDX, TOP_MARK_IDX, BOTTOM_MARK_IDX,
  type MarkedBox, type Vec3,
} from '@/examples/projective/schwartz-pappus/box';

import { addBar, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import { Stage } from '../_gallery/stage';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const DARK = LOOK === 'dark';
const params = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (params.has(k) && Number.isFinite(Number(params.get(k))) ? Number(params.get(k)) : d);

const C = num('c', 0.2), D = num('d', 0.4);
const MAX_DEPTH = 11;

installHouseStyle(LOOK);

const stage = new Stage({ background: P.bg, fov: 30, flat: true });

// ── geometry ────────────────────────────────────────────────────────────────

const chart = (p: Vec3): [number, number] => [p[0] / (p[1] + p[2]), p[1] / (p[1] + p[2])];

/** pappusChildren with each homogeneous point rescaled. The raw intersections
 *  grow geometrically in size (a cross of crosses at every level) and overflow
 *  to NaN at depth 12; rescaling changes no projective point. */
const unit = (p: Vec3): Vec3 => { const s = Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])); return [p[0] / s, p[1] / s, p[2] / s]; };
const rescale = (M: MarkedBox): MarkedBox => M.map(unit) as unknown as MarkedBox;
function children(M: MarkedBox): { t: MarkedBox; b: MarkedBox } {
  const ch = pappusChildren(M);
  return { t: rescale(ch.t), b: rescale(ch.b) };
}

/** Boxes by depth: levels[n] holds the 2ⁿ boxes of depth n, top to bottom. */
const levels: MarkedBox[][] = [[initialBox(C, D)]];
for (let n = 1; n <= MAX_DEPTH; n++) {
  const next: MarkedBox[] = [];
  for (const M of levels[n - 1]) { const ch = children(M); next.push(ch.t, ch.b); }
  levels.push(next);
}

/** The arc, in order from the top mark to the bottom mark. Depth-first in
 *  tree order (t before b), emitting each box's top mark, and refining a box
 *  until its two marks — both on the curve — are within ARC_EPS. Fixed depth is
 *  not enough: along t t t … the marks creep into the top mark only like 1/n,
 *  so a depth-16 polyline would draw a long straight chord there. */
const ARC_EPS = 0.0015, ARC_MAX_DEPTH = 2000;
function arcPoints(): number[] {
  const out: number[] = [];
  const stack: [MarkedBox, number][] = [[levels[0][0], 0]];
  while (stack.length) {
    const [M, n] = stack.pop()!;
    const [tx, ty] = chart(M[TOP_MARK_IDX]), [bx, by] = chart(M[BOTTOM_MARK_IDX]);
    if (n >= ARC_MAX_DEPTH || Math.hypot(tx - bx, ty - by) < ARC_EPS) { out.push(tx, ty, 0.002); continue; }
    const ch = children(M);
    stack.push([ch.b, n + 1], [ch.t, n + 1]);
  }
  const [x, y] = chart(levels[0][0][BOTTOM_MARK_IDX]);
  out.push(x, y, 0.002);
  return out;
}

// ── inks ────────────────────────────────────────────────────────────────────

/** depth → hue: steel blue at the root drifting to plum at the leaves */
const hueOf = (n: number): number => 250 + (60 * n) / MAX_DEPTH;
const lin = (L: number, Cc: number, h: number): THREE.Color => {
  const [r, g, b] = oklchLinear(L, Cc, h);
  return new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
};

const res = new THREE.Vector2(window.innerWidth, window.innerHeight);
const lineMat = (color: THREE.Color, width: number, opacity = 1): LineMaterial => {
  const m = new LineMaterial({ color: color.getHex(THREE.LinearSRGBColorSpace), linewidth: width, worldUnits: false, transparent: opacity < 1, opacity });
  m.color.copy(color);
  m.resolution.copy(res);
  return m;
};
const allLineMats: LineMaterial[] = [];

// ── scene objects ───────────────────────────────────────────────────────────

/** Filled current-depth boxes (two triangles each). */
const fillGeom = new THREE.BufferGeometry();
const fillMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false });
const fills = new THREE.Mesh(fillGeom, fillMat);
fills.frustumCulled = false;
fills.position.z = -0.002;
stage.scene.add(fills);

/** Outlines: one LineSegments2 per depth, older depths fainter and thinner. */
const outlines: LineSegments2[] = [];
for (let n = 0; n <= MAX_DEPTH; n++) {
  const segs: number[] = [];
  for (const M of levels[n]) {
    const q = CORNER_IDX.map((i) => chart(M[i]));
    for (let e = 0; e < 4; e++) segs.push(q[e][0], q[e][1], 0, q[(e + 1) % 4][0], q[(e + 1) % 4][1], 0);
  }
  const g = new LineSegmentsGeometry();
  g.setPositions(segs);
  const m = lineMat(lin(DARK ? 0.72 : 0.45, 0.17, hueOf(n)), 1.2);
  allLineMats.push(m);
  const o = new LineSegments2(g, m);
  o.frustumCulled = false;
  o.visible = false;
  stage.scene.add(o);
  outlines.push(o);
}

/** The arc itself, in ink, on top. */
const arcMat = lineMat(lin(DARK ? 0.9 : 0.22, 0.03, 270), 1.6, 0);
allLineMats.push(arcMat);
{
  const g = new LineGeometry();
  g.setPositions(arcPoints());
  const arc = new Line2(g, arcMat);
  arc.frustumCulled = false;
  arc.renderOrder = 2;
  stage.scene.add(arc);
}

/** Marked points of the current depth. */
const markGeom = new THREE.BufferGeometry();
const markMat = new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, color: new THREE.Color(P.accent), transparent: true });
{
  // round dots
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const cx = cv.getContext('2d')!;
  cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(32, 32, 30, 0, 2 * Math.PI); cx.fill();
  markMat.map = new THREE.CanvasTexture(cv);
  markMat.alphaTest = 0.4;
}
const marks = new THREE.Points(markGeom, markMat);
marks.frustumCulled = false;
marks.renderOrder = 3;
stage.scene.add(marks);

window.addEventListener('resize', () => {
  res.set(window.innerWidth, window.innerHeight);
  for (const m of allLineMats) m.resolution.copy(res);
});

// ── state ───────────────────────────────────────────────────────────────────

let depth = 0;
/** 0 → 1 as a freshly shown depth fades in */
let fadeIn = 1;

function showDepth(n: number): void {
  depth = n;
  fadeIn = 0;
  // outlines: the current depth in full ink, the two before it faint, older hidden
  for (let k = 0; k <= MAX_DEPTH; k++) {
    const o = outlines[k];
    o.visible = k <= n && k >= n - 2;
    const m = o.material as LineMaterial;
    const age = n - k;
    m.linewidth = age === 0 ? Math.max(0.8, 2.0 - 0.12 * k) : 0.9;
    m.opacity = age === 0 ? 1 : age === 1 ? 0.35 : 0.18;
    m.transparent = age > 0;
  }
  // fills for the current depth
  const boxes = levels[n];
  const pos = new Float32Array(boxes.length * 18), col = new Float32Array(boxes.length * 18);
  const [r0, g0, b0] = oklchLinear(DARK ? 0.32 : 0.88, DARK ? 0.08 : 0.075, hueOf(n));
  const [r1, g1, b1] = oklchLinear(DARK ? 0.38 : 0.81, DARK ? 0.1 : 0.1, hueOf(n));
  boxes.forEach((M, i) => {
    const q = CORNER_IDX.map((k) => chart(M[k]));
    const tri = [q[0], q[1], q[2], q[0], q[2], q[3]];
    const c = i % 2 === 0 ? [r0, g0, b0] : [r1, g1, b1];   // t-children and b-children alternate
    tri.forEach((p, v) => { pos.set([p[0], p[1], 0], 18 * i + 3 * v); col.set(c, 18 * i + 3 * v); });
  });
  fillGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  fillGeom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // marks: each box's top mark, plus the last bottom mark (shown up to depth 7)
  if (n <= 7) {
    const mp: number[] = [];
    for (const M of boxes) { const [x, y] = chart(M[TOP_MARK_IDX]); mp.push(x, y, 0.004); }
    const [x, y] = chart(boxes[boxes.length - 1][BOTTOM_MARK_IDX]); mp.push(x, y, 0.004);
    markGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mp), 3));
    marks.visible = true;
    markMat.size = n <= 3 ? 7 : n <= 5 ? 5.5 : 4.5;
  } else marks.visible = false;
  readout.textContent = `depth ${n} · ${(2 ** n).toLocaleString()} ${n === 0 ? 'box' : 'boxes'}`;
  minus.disabled = n === 0; plus.disabled = n === MAX_DEPTH;
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
const play = el('button', 'g-play', '❚❚');
play.title = 'play the subdivision';
bar.appendChild(play);
const minus = el('button', 'g-chip', '−');
minus.title = 'one level shallower';
const readout = el('span', 'g-readout');
readout.style.textAlign = 'center';
readout.style.minWidth = '9.5em';
const plus = el('button', 'g-chip', '+');
plus.title = 'one level deeper';
bar.append(minus, readout, plus);
const arcBtn = el('button', 'g-chip on', 'curve');
arcBtn.title = 'show the limit arc';
bar.appendChild(arcBtn);
for (const b of [minus, plus]) { b.style.fontSize = '17px'; b.style.padding = '2px 10px'; }

let showArc = true;
let playing = !params.has('depth');
let clock = 0, last = performance.now();
const STEP = 1.1, HOLD = 3.2;
function stopPlay(): void { playing = false; play.textContent = '▶'; }
if (!playing) play.textContent = '▶';
play.addEventListener('click', () => {
  playing = !playing; play.textContent = playing ? '❚❚' : '▶';
  if (playing && depth === MAX_DEPTH) showDepth(0);
  clock = 0; last = performance.now();
});
minus.addEventListener('click', () => { stopPlay(); if (depth > 0) showDepth(depth - 1); });
plus.addEventListener('click', () => { stopPlay(); if (depth < MAX_DEPTH) showDepth(depth + 1); });
arcBtn.addEventListener('click', () => { showArc = !showArc; arcBtn.classList.toggle('on', showArc); });
stage.controls.addEventListener('start', stopPlay);

stage.frame(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fadeIn = Math.min(1, fadeIn + dt / 0.45);
  fillMat.opacity = fadeIn;
  (outlines[depth].material as LineMaterial).opacity = fadeIn;
  (outlines[depth].material as LineMaterial).transparent = fadeIn < 1;
  markMat.opacity = fadeIn;
  // the arc shows once the boxes are fine enough to be read against it
  const arcTarget = showArc ? Math.min(1, Math.max(0, (depth - 2) / 4)) * 0.9 + (showArc && depth >= 6 ? 0.1 : 0) : 0;
  arcMat.opacity += (arcTarget - arcMat.opacity) * Math.min(1, dt * 4);
  arcMat.transparent = arcMat.opacity < 0.999;
  if (!playing) return;
  clock += dt;
  if (clock >= (depth === MAX_DEPTH ? HOLD : STEP)) {
    clock = 0;
    showDepth(depth === MAX_DEPTH ? 0 : depth + 1);
  }
});

// ── go ──────────────────────────────────────────────────────────────────────

/** Portrait screens turn the picture a quarter turn, so M₀'s long side runs
 *  down the screen (the camera's up vector is M₀'s +x). */
function fit(): void {
  const k = Math.tan((stage.camera.fov * Math.PI) / 360);
  const portrait = window.innerWidth < window.innerHeight;
  const [hw, hh] = portrait ? [0.56, 1.08] : [1.08, 0.56];   // M₀ = [−1,1]×[0,1], with a margin, in screen axes
  const dist = Math.max(hh / (k * (portrait ? 0.68 : 0.7)), hw / (k * stage.camera.aspect * 0.94));
  const cy = 0.5 - (portrait ? 0 : 0.03), cx = portrait ? -0.06 : 0;
  stage.camera.up.set(portrait ? 1 : 0, portrait ? 0 : 1, 0);
  stage.camera.position.set(cx, cy, dist);
  stage.controls.target.set(cx, cy, 0);
  stage.camera.lookAt(stage.controls.target);
}
fit();
window.addEventListener('resize', fit);
showDepth(Math.max(0, Math.min(MAX_DEPTH, Math.round(num('depth', 0)))));
fadeIn = 1;
arcMat.opacity = showArc ? Math.min(1, Math.max(0, (depth - 2) / 4)) * 0.9 + (depth >= 6 ? 0.1 : 0) : 0;
stage.start();
