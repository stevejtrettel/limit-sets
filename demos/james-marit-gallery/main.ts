/**
 * james-marit-gallery — gallery demo: the James–Marit deformations of a
 * once-punctured torus group into SL(4,ℝ), drawn in a fixed affine chart of
 * RP³.
 *
 * Construction (examples/james-marit; group.ts here): a Fuchsian punctured
 * torus group ρ : F₂ → SO(2,1) (tr a = tr b = 2√2 in SL(2,ℝ), commutator
 * parabolic), twisted by the character χ = exp(−φ) with φ(a) = s·ℓ(a),
 * φ(b) = 0, and extended by a cocycle v with v_[a,b] = 0:
 *     g ↦ [ χ(g)ρ(g)  0 ; v_g  1 ].
 * Those cocycles form a 3-dimensional space; the three sliders are
 * coordinates α in it. The basis is adapted: α₁ is the one coboundary
 * direction (conjugation by a shear, a projective change of coordinates, so
 * it only tilts the picture), α₂, α₃ span an orthonormal complement.
 *
 * The chart (fixed, no PCA): every element fixes e₄ and acts on R⁴/e₄ by
 * χρ, so the limit set lies on the cone from e₄ over the conic
 * Q = β² − 4αγ = 0, and it meets each line of that cone once. Take the affine
 * chart U = α + γ ≠ 0 (the conic is disjoint from U = 0) with coordinates
 *     (x, z) = ((α − γ)/U, −β/U),   height = t/U.
 * The conic is the unit circle, lines through e₄ are vertical, and the limit
 * set is the graph of a height function over the circle — linear in α. The
 * vertical hairlines are some of those lines through e₄.
 *
 * Twist: s = 0.7 (fixed; ?s= overrides). For s < 1 the twisted group still dominates e₄
 * (|φ(g)| < ℓ(g) for every g — checked over all cyclically reduced words up to
 * length 12, extremal at g = a), so the limit set is this curve. At s = 1, a
 * itself stops being proximal; that is the edge of the family. With χ(a) < 1
 * the curve is only Hölder near the fixed points of a and their images:
 * there a acts with tangential factor λ⁻² and vertical factor λ^(−2(1−s)), so
 * the height behaves like |x|^(1−s) — the sharp spikes. At s = 0 (no twist,
 * the affine deformations) the curve is Lipschitz.
 *
 * Checked: the cocycles satisfy v_[a,b] = 0 to 1e-13; the α₁ height is affine
 * on the circle to 5e-8; and a plain BFS orbit from the repo's own pipeline
 * (jamesMaritAction + seedJamesMarit) lands on this curve to ~1e-3, the
 * sampling scale.
 */
import * as THREE from 'three';

import { sampleCurve } from './curve';
import { jamesMaritGroup } from './group';

import { addBar, addRange, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import { Stage, inkPointsMaterial } from '../_gallery/stage';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);

const S_TWIST = params.has('s') ? Number(params.get('s')) : 0.7;
const A_MAX = 1;
const START: [number, number, number] = (() => {
  const v = params.get('a')?.split(',').map(Number);
  return v && v.length === 3 && v.every(Number.isFinite) ? [v[0], v[1], v[2]] : [0, -0.6, 0.6];
})();

installHouseStyle(LOOK);

const stage = new Stage({ background: P.bg, fov: 30, drift: 0.5 });
const material = inkPointsMaterial({ paper: new THREE.Color(P.bg), size: 1.6, fog: 0.5, pixelRatio: stage.renderer.getPixelRatio() });
stage.frame(() => {
  const d = stage.camera.position.distanceTo(stage.controls.target);
  const u = material.uniforms;
  u.uRefDepth.value = d;
  u.uFogNear.value = d - 1.0;
  u.uFogFar.value = d + 1.6;
});

// ── sample once; heights are linear in α ───────────────────────────────────

const G = jamesMaritGroup(S_TWIST);
const S = sampleCurve(G.gens, 0.006, A_MAX * Math.sqrt(3));
const N = S.count;

const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
{
  const L = LOOK === 'dark' ? 0.74 : 0.47;
  const a = oklchLinear(L, 0.18, 255), b = oklchLinear(L + (LOOK === 'dark' ? -0.06 : 0.08), 0.19, 25);
  for (let i = 0; i < N; i++) {
    const x = S.xz[2 * i], z = S.xz[2 * i + 1];
    pos[3 * i] = x; pos[3 * i + 2] = z;
    const t = 0.5 - 0.5 * Math.cos(Math.atan2(-z, x) - 0.6);   // cyclic in the angle on the circle
    for (let c = 0; c < 3; c++) col[3 * i + c] = a[c] + (b[c] - a[c]) * t;
  }
}
const geom = new THREE.BufferGeometry();
const posAttr = new THREE.BufferAttribute(pos, 3);
geom.setAttribute('position', posAttr);
geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
const points = new THREE.Points(geom, material);
points.frustumCulled = false;
stage.scene.add(points);

// reference: the conic (α = 0 limit set) and hairlines through e₄
{
  const n = 256, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const t = (2 * Math.PI * i) / n; p[3 * i] = Math.cos(t); p[3 * i + 2] = -Math.sin(t); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  stage.scene.add(new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: P.border, transparent: true, opacity: LOOK === 'dark' ? 0.7 : 1 })));
}
const HAIRS = 96;
const hairIdx: number[] = [];
{
  const best = new Array<number>(HAIRS).fill(-1), dist = new Array<number>(HAIRS).fill(Infinity);
  for (let i = 0; i < N; i++) {
    const th = (Math.atan2(-S.xz[2 * i + 1], S.xz[2 * i]) + 2 * Math.PI) % (2 * Math.PI);
    const k = Math.round((th / (2 * Math.PI)) * HAIRS) % HAIRS;
    const d = Math.abs(th - (2 * Math.PI * k) / HAIRS);
    if (d < dist[k]) { dist[k] = d; best[k] = i; }
  }
  for (const i of best) if (i >= 0) hairIdx.push(i);
}
const hairPos = new Float32Array(hairIdx.length * 6);
const hairGeom = new THREE.BufferGeometry();
hairGeom.setAttribute('position', new THREE.BufferAttribute(hairPos, 3));
stage.scene.add(new THREE.LineSegments(hairGeom, new THREE.LineBasicMaterial({ color: P.border, transparent: true, opacity: LOOK === 'dark' ? 0.55 : 0.9 })));

const alpha: [number, number, number] = [...START];
function update(): void {
  const [a1, a2, a3] = alpha;
  for (let i = 0; i < N; i++) pos[3 * i + 1] = a1 * S.h[3 * i] + a2 * S.h[3 * i + 1] + a3 * S.h[3 * i + 2];
  posAttr.needsUpdate = true;
  hairIdx.forEach((i, j) => {
    hairPos[6 * j] = hairPos[6 * j + 3] = pos[3 * i];
    hairPos[6 * j + 2] = hairPos[6 * j + 5] = pos[3 * i + 2];
    hairPos[6 * j + 1] = 0;
    hairPos[6 * j + 4] = pos[3 * i + 1];
  });
  (hairGeom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
const play = el('button', 'g-play', '▶');
play.title = 'circle through the deformations';
bar.appendChild(play);
const ranges = (['α₁', 'α₂', 'α₃'] as const).map((name, i) => {
  bar.appendChild(el('span', 'g-label', name));
  const r = addRange(bar, -A_MAX, A_MAX, 0.001, alpha[i]);
  r.style.width = '110px';
  r.addEventListener('input', () => { stopPlay(); alpha[i] = Number(r.value); update(); });
  return r;
});
ranges[0].title = 'a coboundary: a projective change of coordinates, it only tilts the curve';
const flat = el('button', 'g-chip', 'α = 0');
flat.title = 'the undeformed group: the conic';
bar.appendChild(flat);
flat.addEventListener('click', () => { stopPlay(); alpha.fill(0); ranges.forEach((r) => { r.value = '0'; }); update(); });

const foot = el('div', 'g-foot', `twist s = ${S_TWIST}  ·  α₁ is a coboundary, so it only tilts the curve; α₂ and α₃ change the group`);
document.body.appendChild(foot);

let playing = false, last = 0, phase = Math.atan2(START[2], START[1]);
const R0 = Math.min(A_MAX, Math.hypot(START[1], START[2]) || 0.8);
function stopPlay(): void { playing = false; play.textContent = '▶'; }
play.addEventListener('click', () => {
  playing = !playing;
  play.textContent = playing ? '❚❚' : '▶';
  phase = Math.atan2(alpha[2], alpha[1]);
  last = performance.now();
});
stage.frame(() => {
  if (!playing) return;
  const now = performance.now();
  phase += Math.min(0.05, (now - last) / 1000) * (2 * Math.PI / 16);
  last = now;
  alpha[1] = R0 * Math.cos(phase); alpha[2] = R0 * Math.sin(phase);
  ranges[1].value = String(alpha[1]); ranges[2].value = String(alpha[2]);
  update();
});

// ── go ──────────────────────────────────────────────────────────────────────

update();
const aspect = window.innerWidth / window.innerHeight;
const fitDist = 1.55 / (Math.tan((15 * Math.PI) / 180) * Math.min(1, aspect));
stage.camera.position.set(2.2, 2.0, 4.6).setLength(Math.max(5.6, fitDist));
stage.controls.target.set(0, 0.2, 0);
stage.start();
