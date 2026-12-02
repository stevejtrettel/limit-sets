/**
 * c32-pingpong — gallery demo: the ping-pong certificate that C-32 is thin.
 *
 * K ⊂ ℝ⁶ is the cone on 254 extremal rays (u-basis; 33 facets, 680 edges, all
 * exact via core/convex). The eleven branch maps Gᵢ = ±T⁻¹Sᵏ(E) satisfy GᵢK ⊆ K
 * (exact integer certificate, c32-certificate/), so ⟨T̄, B̄⟩ ≅ ℤ ∗ C₆
 * projectively, and C-32 has infinite index in Sp_Ω(ℤ).
 *
 * Picture, in the repo's explicit chart (c32-domain: u-basis, patch y₀ = 1,
 * axes (y₂, y₄, y₅) — no PCA): ℙ(K) as a glass solid with its true 1-skeleton
 * as hairlines; at depth d the 11ᵈ pieces G_w K, w a word of length d, nested
 * inside it; and the limit set. Points of Λ inside ℙ(K) are coloured by the
 * piece that holds them; Λ is NOT contained in ℙ(K), and the rest of it is
 * drawn faint grey, outside.
 *
 * A piece G_{i₁…i_d}K is inked by its LAST letter i_d, because it is the image
 * under G_{i₁…i_{d−1}} of the depth-1 piece G_{i_d}K: each piece of one level
 * holds a small copy of the eleven-colour picture. Letters are grouped by k
 * (T⁻¹Sᵏ and T⁻¹SᵏE share a hue, the E twin lighter); the hue runs once round
 * the circle in k, matching k ∈ ℤ/6.
 *
 * Bodies are the 3-D convex hulls of the projected rays — the shadow of each
 * cone in this chart, as in the c32 viewer. Shadows can overlap even where the
 * cones are disjoint in ℝ⁶.
 */
import * as THREE from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

import { symplecticAction, seedSymplectic } from '@/examples/hypergeometric/degree6-symplectic';
import { generateOrbit } from '@/core/orbit';
import { c32Chart, DEFAULT_COORD, DEFAULT_DENOM, DEFAULT_AXES } from '@/examples/hypergeometric/c32-domain';

import { addBar, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import { Stage, inkPointsMaterial } from '../_gallery/stage';
import { BRANCH, C32_EXAMPLE, K, itineraries, letterKind, pieceRaysCompanion, wordsOfLength } from './pingpong';

const LOOK = lookFromUrl();
const DARK = LOOK === 'dark';
const P = palette(LOOK);
const params = new URLSearchParams(location.search);

const MAX_DEPTH = 3;
const ORBIT_DEPTH = 12;          // ~1.06M orbit points, ~¼ of them inside ℙ(K)
const START_DEPTH = params.has('depth') ? Math.max(0, Math.min(MAX_DEPTH, Number(params.get('depth')))) : 1;

installHouseStyle(LOOK);

// ── chart ───────────────────────────────────────────────────────────────────

const axes = (params.get('axes')?.split(',').map(Number) as [number, number, number] | undefined) ?? [...DEFAULT_AXES] as [number, number, number];
const COORD = params.get("coord") ?? DEFAULT_COORD;
const chart = c32Chart(COORD, DEFAULT_DENOM, axes);
const out3 = new Float64Array(3);

function projectRays(raysC: Float64Array): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let n = 0; n < raysC.length / 6; n++) {
    if (chart.embed(raysC, 6 * n, out3, 0)) pts.push(new THREE.Vector3(out3[0], out3[1], out3[2]));
  }
  return pts;
}

// ── inks ────────────────────────────────────────────────────────────────────

/** Hue by k ∈ ℤ/6 (once round the circle), E twin lighter. */
const HUES = [252, 18, 140, 72, 318, 200];
function letterInk(i: number): [number, number, number] {
  const { k, e } = letterKind(i);
  const L = DARK ? (e ? 0.80 : 0.68) : (e ? 0.66 : 0.50);
  return oklchLinear(L, e ? 0.15 : 0.19, HUES[k]);
}
const K_INK = oklchLinear(DARK ? 0.78 : 0.4, 0.012, 80);   // neutral graphite: no piece hue
const GREY = oklchLinear(DARK ? 0.55 : 0.72, 0.01, 80);

// ── stage ───────────────────────────────────────────────────────────────────

const stage = new Stage({ background: P.bg, fov: 30, drift: 0.45 });
const pr = stage.renderer.getPixelRatio();
const paper = new THREE.Color(P.bg);
const inMat = inkPointsMaterial({ paper, size: 2.4, fog: 0.45, pixelRatio: pr });
const outMat = inkPointsMaterial({ paper, size: 1.4, fog: 0.55, pixelRatio: pr });

/**
 * Glass for a convex body: flat-shaded from a light at the viewer's upper left,
 * more opaque at grazing angles so the silhouette reads.
 */
function glassMaterial(side: THREE.Side, alpha: number, rim: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: alpha }, uRim: { value: rim }, uPaper: { value: paper } },
    vertexShader: /* glsl */`
      attribute vec3 color;
      attribute float aW;
      varying vec3 vColor, vN, vV;
      varying float vW;
      void main() {
        vW = aW;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = -mv.xyz;
        vColor = color;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha, uRim;
      uniform vec3 uPaper;
      varying vec3 vColor, vN, vV;
      varying float vW;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV);
        if (!gl_FrontFacing) n = -n;
        float ndv = abs(dot(n, v));
        vec3 L = normalize(vec3(-0.45, 0.75, 0.5));
        float lit = 0.62 + 0.38 * max(dot(n, L), 0.0);
        float a = vW * (uAlpha + uRim * pow(1.0 - ndv, 2.0));
        gl_FragColor = vec4(vColor * lit, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side,
  });
}

/** Triangulated hull (non-indexed, flat normals), vertex-coloured, with a per-body opacity weight. */
function hullTriangles(pts: THREE.Vector3[], rgb: [number, number, number], pos: number[], col: number[], wts: number[], w = 1): void {
  const hull = new ConvexHull().setFromPoints(pts);
  for (const f of hull.faces) {
    const loop: THREE.Vector3[] = [];
    let e = f.edge;
    do { loop.push(e.head().point); e = e.next; } while (e !== f.edge);
    for (let t = 1; t + 1 < loop.length; t++) {
      for (const p of [loop[0], loop[t], loop[t + 1]]) { pos.push(p.x, p.y, p.z); col.push(rgb[0], rgb[1], rgb[2]); wts.push(w); }
    }
  }
}

function bodyGeometry(pos: number[], col: number[], wts?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('aW', new THREE.Float32BufferAttribute(wts ?? new Array(pos.length / 3).fill(1), 1));
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Back-then-front glass pair for one geometry. */
function glass(g: THREE.BufferGeometry, alpha: number, rim: number, order: number): THREE.Group {
  const grp = new THREE.Group();
  const back = new THREE.Mesh(g, glassMaterial(THREE.BackSide, alpha * 0.8, rim * 0.6));
  const front = new THREE.Mesh(g, glassMaterial(THREE.FrontSide, alpha, rim));
  back.renderOrder = order; front.renderOrder = order + 1;
  back.frustumCulled = front.frustumCulled = false;
  grp.add(back, front);
  return grp;
}

/** Crease edges of a hull mesh (coplanar triangles merged away). */
function creaseLines(g: THREE.BufferGeometry, rgb: [number, number, number], opacity: number, order: number): THREE.LineSegments {
  const eg = new THREE.EdgesGeometry(g, 2);
  const m = new THREE.LineBasicMaterial({ color: new THREE.Color().setRGB(...rgb, THREE.LinearSRGBColorSpace), transparent: true, opacity, depthWrite: false });
  const ls = new THREE.LineSegments(eg, m);
  ls.renderOrder = order;
  return ls;
}

// ── K ───────────────────────────────────────────────────────────────────────

const world = new THREE.Group();
stage.scene.add(world);

const K_PTS = projectRays(pieceRaysCompanion([[1, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, 1, 0, 0], [0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 1]]));
const centre = new THREE.Vector3();
for (const p of K_PTS) centre.add(p);
centre.divideScalar(K_PTS.length);
let kRadius = 0;
for (const p of K_PTS) kRadius = Math.max(kRadius, p.distanceTo(centre));

{
  const pos: number[] = [], col: number[] = [];
  hullTriangles(K_PTS, K_INK, pos, col, []);
  world.add(glass(bodyGeometry(pos, col), DARK ? 0.05 : 0.045, DARK ? 0.22 : 0.2, 10));
  // the true 1-skeleton: all 680 edges of K, projected (interior chords included)
  const seg = new Float32Array(K.edges.length * 6);
  K.edges.forEach(([a, b], n) => {
    seg.set([K_PTS[a].x, K_PTS[a].y, K_PTS[a].z, K_PTS[b].x, K_PTS[b].y, K_PTS[b].z], 6 * n);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(seg, 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
    color: new THREE.Color().setRGB(...K_INK, THREE.LinearSRGBColorSpace), transparent: true, opacity: DARK ? 0.24 : 0.2, depthWrite: false,
  }));
  lines.renderOrder = 9;
  world.add(lines);
}

// ── pieces, per depth (built lazily) ────────────────────────────────────────

interface Level { group: THREE.Group; outline: THREE.Group; count: number }
const levels: (Level | null)[] = new Array(MAX_DEPTH + 1).fill(null);

function buildLevel(d: number): Level {
  const words = wordsOfLength(d);
  const pos: number[] = [], col: number[] = [], wts: number[] = [];
  const outline = new THREE.Group();
  for (const { w, M } of words) {
    const ink = letterInk(w[w.length - 1]);
    const pts = projectRays(pieceRaysCompanion(M));
    // Deeper pieces get opacity in inverse proportion to their size, so every
    // piece puts down about the same ink. Without it the few long shadows (T⁻¹
    // only rescales y₀, so words ending in T⁻¹ keep shadows nearly the size of K's)
    // bury the small pieces where the limit set is.
    const c = new THREE.Vector3();
    for (const p of pts) c.add(p);
    c.divideScalar(pts.length);
    let r = 0;
    for (const p of pts) r = Math.max(r, p.distanceTo(c));
    const wt = d === 1 ? 1 : Math.min(1, (((d === 2 ? 0.3 : 0.16) * kRadius) / r) ** 1.5);
    const p0 = pos.length;
    hullTriangles(pts, ink, pos, col, wts, wt);
    if (d < MAX_DEPTH) {
      // crease outlines: the frame this level draws around the next one
      const g = bodyGeometry(pos.slice(p0), col.slice(p0));
      outline.add(creaseLines(g, ink, (d === 1 ? 0.55 : 0.4) * wt, 30));
      g.dispose();
    }
  }
  const group = new THREE.Group();
  const alpha = d === 1 ? 0.05 : d === 2 ? 0.09 : 0.13;
  const rim = d === 1 ? 0.24 : 0.3;
  group.add(glass(bodyGeometry(pos, col, wts), DARK ? alpha * 0.9 : alpha, rim, 20));
  return { group, outline, count: words.length };
}

// ── the limit set ───────────────────────────────────────────────────────────

const action = symplecticAction(C32_EXAMPLE);
const seed = seedSymplectic(action);
const orbit = generateOrbit(action, seed.basepoint, ORBIT_DEPTH);
const itin = itineraries(orbit.vecs, orbit.count, MAX_DEPTH);

const inIdx: number[] = [];
const inPos: number[] = [];
const outPos: number[] = [];
const OUT_R = 2.6 * kRadius;   // the rest of Λ, kept near K (the chart sends some of it to infinity)
for (let p = 0; p < orbit.count; p++) {
  if (!chart.embed(orbit.vecs, 6 * p, out3, 0)) continue;
  if (itin.level[p] >= 0) { inIdx.push(p); inPos.push(out3[0], out3[1], out3[2]); continue; }
  const dx = out3[0] - centre.x, dy = out3[1] - centre.y, dz = out3[2] - centre.z;
  if (dx * dx + dy * dy + dz * dz < OUT_R * OUT_R) outPos.push(out3[0], out3[1], out3[2]);
}

const inGeom = new THREE.BufferGeometry();
inGeom.setAttribute('position', new THREE.Float32BufferAttribute(inPos, 3));
const inCol = new Float32Array(inPos.length);
inGeom.setAttribute('color', new THREE.BufferAttribute(inCol, 3));
const inPoints = new THREE.Points(inGeom, inMat);
inPoints.frustumCulled = false;
// drawn after the glass (which writes no depth), so the trapped points stay crisp
inMat.transparent = true;
inPoints.renderOrder = 100;
world.add(inPoints);

const outGeom = new THREE.BufferGeometry();
outGeom.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
const outCol = new Float32Array(outPos.length);
for (let i = 0; i < outCol.length; i += 3) outCol.set(GREY, i);
outGeom.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
const outPoints = new THREE.Points(outGeom, outMat);
outPoints.frustumCulled = false;
world.add(outPoints);

/** Colour each trapped point by its piece at depth d (its d-th letter). */
function colourPoints(d: number): void {
  for (let n = 0; n < inIdx.length; n++) {
    const p = inIdx[n];
    const lev = itin.level[p];
    const rgb = d === 0 || lev === 0 ? K_INK : letterInk(itin.letters[MAX_DEPTH * p + Math.min(d, lev) - 1]);
    inCol.set(rgb, 3 * n);
  }
  (inGeom.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
}

// ── depth ───────────────────────────────────────────────────────────────────

let depth = -1;
function setDepth(d: number): void {
  if (d === depth) return;
  depth = d;
  for (let l = 1; l <= MAX_DEPTH; l++) {
    const lv = levels[l];
    if (lv) { world.remove(lv.group); world.remove(lv.outline); }
  }
  if (d >= 1) {
    const lv = (levels[d] ??= buildLevel(d));
    world.add(lv.group);
    if (d === 1) world.add(lv.outline);
  }
  if (d >= 2) {
    // the previous level as a faint frame around the new pieces
    const pv = (levels[d - 1] ??= buildLevel(d - 1));
    world.add(pv.outline);
  }
  colourPoints(d);
  chips.forEach((c, i) => c.classList.toggle('on', i === d));
  readout.textContent = d === 0 ? 'K' : d === 1 ? '11 pieces Gᵢ K' : d === 2 ? '121 pieces GᵢGⱼ K' : '1331 pieces';
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
bar.appendChild(el('span', 'g-label', 'depth'));
const chips: HTMLButtonElement[] = [];
for (let d = 0; d <= MAX_DEPTH; d++) {
  const c = el('button', 'g-chip', String(d));
  c.title = d === 0 ? 'K alone' : `the ${11 ** d} pieces at ping-pong depth ${d}`;
  c.addEventListener('click', () => setDepth(d));
  bar.appendChild(c);
  chips.push(c);
}
bar.appendChild(el('span', 'g-sep'));
const readout = el('span', 'g-readout');
bar.appendChild(readout);
bar.appendChild(el('span', 'g-sep'));
const restChip = el('button', 'g-chip on', 'rest of Λ');
restChip.title = 'the part of the limit set outside ℙ(K)';
restChip.addEventListener('click', () => {
  outPoints.visible = !outPoints.visible;
  restChip.classList.toggle('on', outPoints.visible);
});
bar.appendChild(restChip);

// ── card ────────────────────────────────────────────────────────────────────

const narrow = window.innerWidth < 640;
const card = el('div', 'g-card');
Object.assign(card.style, {
  position: 'fixed', right: narrow ? '16px' : '24px', top: narrow ? 'auto' : '24px', bottom: narrow ? '150px' : 'auto',
  left: narrow ? '16px' : 'auto', maxWidth: narrow ? 'none' : '330px', borderRadius: '12px', padding: '12px 14px',
  font: `400 ${narrow ? 11 : 12}px/1.45 'IBM Plex Sans', 'Helvetica Neue', sans-serif`, color: P.secondary,
});
const sw = (i: number): string => {
  const [r, g, b] = letterInk(i).map((x) => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)));
  return `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:rgb(${r},${g},${b});margin-right:2px"></span>`;
};
const swatches = BRANCH.map((_, i) => sw(i)).join('');
card.innerHTML =
  `<div style="color:${P.ink};font:italic ${narrow ? 14 : 15}px/1.3 'EB Garamond',Georgia,serif;margin-bottom:4px">C-32 in Sp(6, ℤ)</div>` +
  `α = (0,0,0,0,⅙,⅚), β = (¼,¾,1⁄12,5⁄12,7⁄12,11⁄12). Group and catalogue: Bajpai–Doña–Nitsche.<br>` +
  `K: cone on 254 rays in ℝ⁶, 33 facets, 680 edges. ` +
  `G<sub>i</sub> = T⁻¹, ±T⁻¹S<sup>k</sup>, ±T⁻¹S<sup>k</sup>E; G<sub>i</sub>K ⊆ K checked exactly in integers.<br>` +
  `<span style="white-space:nowrap">${swatches}</span> the eleven G<sub>i</sub>K · grey: Λ outside ℙ(K)` +
  (narrow ? '' : `<br><span style="font-size:11px">chart: u-basis, y₀ = 1, axes (y${axes[0]}, y${axes[1]}, y${axes[2]})</span>`);
document.body.appendChild(card);
if (params.get('card') === '0') card.style.display = 'none';

// ── camera ──────────────────────────────────────────────────────────────────

world.position.copy(centre).multiplyScalar(-1);
function fit(): void {
  const t = Math.tan((stage.camera.fov * Math.PI) / 360);
  const R = kRadius * 1.02;
  const dist = Math.max(R / (t * 0.78), R / (t * stage.camera.aspect * 0.86));
  stage.camera.position.set(0.55, 0.42, 1).setLength(dist);
  stage.controls.target.set(0, narrow ? -0.12 * kRadius : 0, 0);
}
fit();
window.addEventListener('resize', fit);

for (const m of [inMat, outMat]) {
  stage.frame(() => {
    const d = stage.camera.position.distanceTo(stage.controls.target);
    m.uniforms.uRefDepth.value = d;
    m.uniforms.uFogNear.value = d - 0.6 * kRadius;
    m.uniforms.uFogFar.value = d + 1.6 * kRadius;
  });
}

setDepth(START_DEPTH);
stage.start();
