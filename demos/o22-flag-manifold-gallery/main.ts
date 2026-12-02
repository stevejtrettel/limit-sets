/**
 * o22-flag-manifold-gallery — gallery build of the O(2,2) ruling-circles demo.
 *
 * The isotropic planes of R^{2,2} are the two rulings of the quadric
 * RP¹ × RP¹, so Iso₂ is two circles, and O(2,2) acts on them by Möbius maps —
 * a ruling-swapping element (det −1) exchanges the circles. Same data and
 * pipeline as demos/o22-flag-manifold (examples/o22/rulings.ts): each
 * generator factored once into its 2×2 pair, one certified seed per circle,
 * non-backtracking orbit. Groups: the 15 hypergeometric groups of the d4-o22
 * atlas table and the hand-built examples of examples/o22/catalog.
 *
 * Picture: each RP¹ as a round circle (angle doubling), every orbit point a
 * short radial tick, in translucent ink so density shows; ruling A in steel
 * blue, ruling B in rose.
 */
import * as THREE from 'three';

import { examples } from '@/examples/o22/catalog';
import { hypergeometricO22Examples, resolveO22Example } from '@/examples/o22/fromHypergeometric';
import { makeRulingCircleAction, seedRulingCircles } from '@/examples/o22/rulings';
import { generateOrbit, totalNodes } from '@/core/orbit';

import { addBar, el, installHouseStyle, lookFromUrl, oklchLinear, palette } from '../_gallery/house';
import { Stage } from '../_gallery/stage';
import { installCloudStyle } from '../_limitcloud/ui';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);
const DARK = LOOK === 'dark';

/** Every group: the hypergeometric table first, then the hand-built ones. */
const HYP = hypergeometricO22Examples();
const HAND = examples().filter((e) => e.id !== 'o22-sl2-times-id');   // that one only ever fills a single point per circle
const IDS = [...HYP.map((e) => e.id), ...HAND.map((e) => e.id)];
const START_ID = params.get('id') ?? 'd4-o22-13';
/** ticks per seeded circle orbit */
const BUDGET = Number(params.get('n') ?? 90000);

installHouseStyle(LOOK);
installCloudStyle(P);
const infoBlock = el('div', 'g-title');
const meta = el('p', 'lc-meta');
infoBlock.appendChild(meta);
document.body.appendChild(infoBlock);
const note = el('div', 'lc-note');
document.body.appendChild(note);
const css = document.createElement('style');
css.textContent = `.o22-lab { position: fixed; transform: translate(-50%, 0); font: italic 16px/1 'EB Garamond', Georgia, serif; color: ${P.secondary}; pointer-events: none; }`;
document.head.appendChild(css);
const labA = el('div', 'o22-lab', 'ruling A');
const labB = el('div', 'o22-lab', 'ruling B');
document.body.append(labA, labB);

const stage = new Stage({ background: P.bg, fov: 30, flat: true });

const INK_A = oklchLinear(DARK ? 0.78 : 0.42, 0.16, 250);
const INK_B = oklchLinear(DARK ? 0.76 : 0.52, 0.19, 15);
const R_IN = 0.64, R_OUT = 1.36;

// layout: side by side, or stacked on a tall screen
let centers: [[number, number], [number, number]] = [[-1.75, 0], [1.75, 0]];
function layout(): void {
  const tall = window.innerWidth / window.innerHeight < 0.9;
  centers = tall ? [[0, 1.55], [0, -1.55]] : [[-1.75, 0], [1.75, 0]];
  const t = Math.tan((stage.camera.fov * Math.PI) / 360);
  const a = window.innerWidth / window.innerHeight;
  const w = tall ? 1.5 : 3.25, h = tall ? 3.1 : 1.5;
  const dist = Math.max(h / (t * (tall ? 0.6 : 0.7)), w / (t * a * 0.8));
  const yOff = tall ? 0.45 : 0.22;
  stage.camera.position.set(0, yOff, dist);
  stage.controls.target.set(0, yOff, 0);
}

const carrierMat = new THREE.LineBasicMaterial({ color: P.border });
const carriers = new THREE.Group();
stage.scene.add(carriers);
const tickMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.25, depthWrite: false, depthTest: false });
const tickGeom = new THREE.BufferGeometry();
const ticks = new THREE.LineSegments(tickGeom, tickMat);
ticks.frustumCulled = false;
stage.scene.add(ticks);

function drawCarriers(): void {
  carriers.clear();
  for (const [cx, cy] of centers) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 256; i++) { const t = (i / 256) * 2 * Math.PI; pts.push(new THREE.Vector3(cx + Math.cos(t), cy + Math.sin(t), -0.01)); }
    carriers.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), carrierMat));
  }
}

function placeLabels(): void {
  const tall = window.innerWidth / window.innerHeight < 0.9;
  [labA, labB].forEach((lab, i) => {
    const [cx, cy] = centers[i];
    const v = new THREE.Vector3(tall ? cx + R_OUT + 0.15 : cx, tall ? cy : cy - R_OUT - 0.12, 0).project(stage.camera);
    lab.style.left = `${((v.x + 1) / 2) * window.innerWidth}px`;
    lab.style.top = `${((1 - v.y) / 2) * window.innerHeight}px`;
    lab.style.transform = tall ? 'translate(0, -50%)' : 'translate(-50%, 0)';
  });
}

let index = 0;
let tickCount = 0;

function select(i: number): void {
  index = i;
  const id = IDS[i];
  const ex = resolveO22Example(id)!;
  pos.textContent = `${i + 1} / ${IDS.length}`;
  const action = makeRulingCircleAction(ex.generators, ex.involutions, ex.labels);
  const found = seedRulingCircles(action, { word: ex.rulingFallbackWord });
  let depth = 1;
  while (totalNodes(action.numGenerators, depth + 1) <= BUDGET) depth++;
  const pos3: number[] = [], col: number[] = [];
  for (const s of found.seeds) {
    const o = generateOrbit(action, Float64Array.of(s.point[0], s.point[1], s.family === 'A' ? 1 : -1), depth);
    for (let j = 0; j < o.count; j++) {
      const c1 = o.vecs[3 * j], c2 = o.vecs[3 * j + 1], onA = o.vecs[3 * j + 2] > 0;
      const n2 = c1 * c1 + c2 * c2;
      if (!(n2 > 0)) continue;
      const x = (c1 * c1 - c2 * c2) / n2, y = (2 * c1 * c2) / n2;   // angle doubling: RP¹ → circle
      const [cx, cy] = centers[onA ? 0 : 1];
      const ink = onA ? INK_A : INK_B;
      pos3.push(cx + R_IN * x, cy + R_IN * y, 0, cx + R_OUT * x, cy + R_OUT * y, 0);
      col.push(...ink, ...ink);
    }
  }
  tickCount = pos3.length / 6;
  tickGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos3, 3));
  tickGeom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  tickMat.opacity = Math.min(0.9, Math.max(0.08, 9 / Math.sqrt(Math.max(1, tickCount))));
  note.textContent = found.seeds.length ? '' : 'No hyperbolic element found to seed either circle.';

  const hyp = HYP.find((e) => e.id === id);
  meta.innerHTML = hyp
    ? `<b>O(2,2)</b> · hypergeometric, degree 4 · ${hyp.label} of ${HYP.length}<br>α = (${hyp.alpha.join(', ')})<br>β = (${hyp.beta.join(', ')})` +
      `<span class="lc-how">Walked as the free product of T = BA⁻¹ and B; ${found.seeds.length === 2 ? 'one seed on each circle' : 'one seed'}, ${depth} letters deep.</span>`
    : `<b>O(2,2)</b> · ${ex.label}<span class="lc-how">${ex.description.split(/(?<=\.)\s/)[0]}</span>`;
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
const prev = el('button', 'g-chip lc-arrow', '‹');
const pos = el('span', 'lc-nav');
const next = el('button', 'g-chip lc-arrow', '›');
prev.title = 'previous group'; next.title = 'next group';
bar.append(prev, pos, next);
prev.addEventListener('click', () => select((index - 1 + IDS.length) % IDS.length));
next.addEventListener('click', () => select((index + 1) % IDS.length));

function relayout(): void { layout(); drawCarriers(); select(index); stage.camera.updateMatrixWorld(); placeLabels(); }
window.addEventListener('resize', relayout);
index = Math.max(0, IDS.indexOf(START_ID));
layout();
drawCarriers();
select(index);
stage.camera.updateMatrixWorld();
stage.camera.updateProjectionMatrix();
stage.frame(placeLabels);
stage.start();
