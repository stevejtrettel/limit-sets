/**
 * O(2,2) on Iso₂ = the two ruling circles — live viewer for the
 * CIRCLE-COORDINATE pipeline (src/examples/o22/rulings.ts).
 *
 * State = (point of one RP¹, which circle); each generator is un-folded once
 * into its 2×2 pair, an orbit step is a single 2×2 product, and the limit
 * set is seeded with one certified fixed point PER circle (a ruling-
 * preserving orbit can never switch circles). Views: the two round circles
 * (angle-doubled RP¹s, family A left / B right) or the affine v₂/v₃ ruling
 * parameters on two horizontal lines.
 *
 * "copy view JSON" posts to /__save-view/o22-flag-manifold →
 * outputs/presets/o22-flag-manifold-view-preset.json for the offline render
 * (scripts/render/o22-flag-manifold.ts).
 */

import * as THREE from 'three';
import { App } from '@/app/App';
import { ControlPanel } from '@/app/ControlPanel';
import { createSphereMaterial } from '@/app/instancedSpheres';
import { buildLimitSetMesh } from '@/app/limitSetMesh';
import { cameraSpecFromApp, viewportFromApp, saveViewPreset } from '@/app/viewExport';
import { autofitCamera } from '@/app/autofit';

import { examples, type O22Example } from '@/examples/o22/catalog';
import { hypergeometricO22Examples, resolveO22Example } from '@/examples/o22/fromHypergeometric';
import {
  makeRulingCircleAction, seedRulingCircles,
  rulingCirclesEmbedding, rulingAffineEmbedding,
  type RulingCircleAction, type CircleSeedPoint,
} from '@/examples/o22/rulings';
import { paletteForScheme } from '@/examples/o22/palette';
import type { ViewPreset } from '@/examples/o22/viewPreset';

import { generateOrbit, type Orbit } from '@/core/orbit';
import { embedOrbit, type SceneEmbedding } from '@/core/scene';
import { schemeForColorDepth, categoryFromOrbit } from '@/render/colorScheme.ts';

const app = new App({ antialias: true });
app.scene.background = new THREE.Color(0xffffff);

const { material, uniforms } = createSphereMaterial();

const DEFAULT_DEPTH  = 10;
const DEFAULT_RADIUS = 0.01;
const DEFAULT_VIEW   = 'circles';

const CIRCLE_SEP = 1.75;   // must match rulingCirclesEmbedding defaults
const CIRCLE_R   = 1;

// ─── State ──────────────────────────────────────────────────────────────────

let currentExample!: O22Example;
let currentAction!:  RulingCircleAction;
let currentSeeds:    CircleSeedPoint[] = [];
let seedNote = '';
/** One orbit per seeded circle (1 or 2). */
let currentOrbits:   Orbit[] = [];
let currentMeshes:   (THREE.Mesh | THREE.LineSegments | null)[] = [];
let currentView:     string = DEFAULT_VIEW;
let drawStyle:       'points' | 'ticks' = 'points';
let depth = DEFAULT_DEPTH;
let colorDepth = 0;
let stats = { kept: 0, totalWords: 0 };

/** Tick marks span radius (circles) / line offset (affine) 0.5 → 1.5, the
 *  carrier sitting at 1 — a sparse limit set reads as a spray of spokes. */
const TICK_INNER = 0.5;
const TICK_OUTER = 1.5;

const embeddingAt = (view: string, r: number): SceneEmbedding =>
  view === 'affine'
    ? rulingAffineEmbedding({ lineOffset: r })
    : rulingCirclesEmbedding({ radius: r });

const embeddingFor = (view: string): SceneEmbedding => embeddingAt(view, 1);

const tickMaterial = new THREE.LineBasicMaterial({ vertexColors: true });

/** One LineSegments per orbit: a radial tick through each orbit point, both
 *  vertices colored by the same letter scheme the sphere mesh uses. */
function buildTickSegments(orbit: Orbit): { obj: THREE.LineSegments | null; kept: number } {
  const inner = embeddingAt(currentView, TICK_INNER);
  const outer = embeddingAt(currentView, TICK_OUTER);
  const scheme = schemeForColorDepth(colorDepth);
  const palette = paletteForScheme(scheme.name);
  const { count, lastGen, parents, stateDim } = orbit;
  const pos = new Float32Array(count * 6);
  const col = new Float32Array(count * 6);
  const p0 = new Float64Array(3), p1 = new Float64Array(3);
  let kept = 0;
  for (let i = 0; i < count; i++) {
    const off = i * stateDim;
    if (!inner.embed(orbit.vecs, off, p0, 0) || !outer.embed(orbit.vecs, off, p1, 0)) continue;
    const cat = scheme.stepsBack < 0 ? 0 : categoryFromOrbit(scheme.stepsBack, lastGen, parents, i);
    const c = palette[cat] ?? palette[0];
    const base = kept * 6;
    for (let k = 0; k < 3; k++) {
      pos[base + k] = p0[k];
      pos[base + 3 + k] = p1[k];
      col[base + k] = c[k];
      col[base + 3 + k] = c[k];
    }
    kept++;
  }
  if (kept === 0) return { obj: null, kept: 0 };
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, kept * 6), 3));
  geom.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, kept * 6), 3));
  const obj = new THREE.LineSegments(geom, tickMaterial);
  app.scene.add(obj);
  return { obj, kept };
}

function loadExample(id: string): void {
  const resolved = resolveO22Example(id);
  if (!resolved) throw new Error(`unknown o22 example '${id}'`);
  currentExample = resolved;
  currentAction = makeRulingCircleAction(
    currentExample.generators, currentExample.involutions, currentExample.labels,
  );
  const found = seedRulingCircles(currentAction, { word: currentExample.rulingFallbackWord });
  currentSeeds = [...found.seeds];
  seedNote = found.note;
  console.log(`[o22-flag-manifold ${id}] ${seedNote}`);
}

function regenerateOrbits(N: number): void {
  const t0 = performance.now();
  currentOrbits = currentSeeds.map((s) =>
    generateOrbit(
      currentAction,
      Float64Array.of(s.point[0], s.point[1], s.family === 'A' ? 1 : -1),
      N,
    ));
  const words = currentOrbits.reduce((sum, o) => sum + o.count, 0);
  console.log(
    `[o22-flag-manifold ${currentExample.id}] BFS depth=${N} ×${currentOrbits.length} seed(s)  ` +
    `words=${words}  (${(performance.now() - t0).toFixed(0)}ms)`,
  );
}

// ─── Guide lines: the carrier circles / affine lines ────────────────────────

let guideLines: THREE.Group | null = null;

function rebuildGuides(): void {
  if (guideLines) {
    app.scene.remove(guideLines);
    for (const child of guideLines.children) (child as THREE.Line).geometry.dispose();
    guideLines = null;
  }
  const lineMat = new THREE.LineBasicMaterial({ color: 0xd0d0d0 });
  const group = new THREE.Group();
  const line = (pts: THREE.Vector3[]): THREE.Line =>
    new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
  if (currentView === 'circles') {
    for (const cx of [-CIRCLE_SEP, CIRCLE_SEP]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 128; i++) {
        const t = (i / 128) * 2 * Math.PI;
        pts.push(new THREE.Vector3(cx + CIRCLE_R * Math.cos(t), CIRCLE_R * Math.sin(t), -0.002));
      }
      group.add(line(pts));
    }
  } else {
    const L = 100;
    for (const y of [1, -1]) {
      group.add(line([new THREE.Vector3(-L, y, -0.002), new THREE.Vector3(L, y, -0.002)]));
    }
  }
  app.scene.add(group);
  guideLines = group;
}

/** One drawable per circle orbit — instanced spheres (points) or a
 *  LineSegments of radial ticks — camera fitted to the union (the picture is
 *  planar — back off along z). Styles differ between rebuilds, so the old
 *  objects are always removed here rather than hot-swapped per mesh. */
function rebuildMesh(autofit: boolean): void {
  for (const old of currentMeshes) {
    if (old) { app.scene.remove(old); old.geometry.dispose(); }
  }
  const embedding = embeddingFor(currentView);
  let keptTotal = 0;
  const meshes: (THREE.Mesh | THREE.LineSegments | null)[] = [];
  for (const orbit of currentOrbits) {
    if (drawStyle === 'ticks') {
      const { obj, kept } = buildTickSegments(orbit);
      meshes.push(obj);
      keptTotal += kept;
    } else {
      const { mesh, kept } = buildLimitSetMesh({
        app, material, embedding, orbit,
        colorDepth, paletteForScheme, previous: null, autofit: false,
      });
      meshes.push(mesh);
      keptTotal += kept;
    }
  }
  currentMeshes = meshes;
  stats = { kept: keptTotal, totalWords: currentOrbits.reduce((s, o) => s + o.count, 0) };

  if (autofit) {
    // Frame the CARRIERS, not just the density — an empty circle stays
    // visible; in tick mode the frame covers the outer tick ends too.
    const fitEmb = drawStyle === 'ticks' ? embeddingAt(currentView, TICK_OUTER) : embedding;
    const guide: number[] = [];
    for (const tag of [1, -1]) {
      for (let k = 0; k < 64; k++) {
        const th = (Math.PI * k) / 64;
        const s = currentView === 'affine'
          ? Float64Array.of(-3 + (6 * k) / 63, 1, tag)
          : Float64Array.of(Math.cos(th), Math.sin(th), tag);
        const out = new Float64Array(3);
        if (fitEmb.embed(s, 0, out, 0)) guide.push(out[0], out[1], out[2]);
      }
    }
    const pts = new Float64Array(keptTotal * 3 + guide.length);
    let n = 0;
    for (const o of currentOrbits) n += embedOrbit(fitEmb, o, pts.subarray(n * 3));
    pts.set(guide, n * 3);
    autofitCamera(app, pts, n + guide.length / 3, { dir: [0, 0, 1] });
  }
  rebuildGuides();
}

// ─── Startup ────────────────────────────────────────────────────────────────

loadExample(examples().find((e) => e.id === 'o22-schottky-pair')!.id);
regenerateOrbits(depth);
rebuildMesh(true);

// ─── HUD ────────────────────────────────────────────────────────────────────

const panel = new ControlPanel({ title: 'O(2,2) — the two ruling circles' });

const selExample = panel.select({
  label: 'example',
  options: [
    ...examples().map((e) => ({ value: e.id, label: e.label })),
    ...hypergeometricO22Examples().map((e) => ({
      value: e.id,
      label: `${e.label} — α=(${e.alpha.join(',')}), β=(${e.beta.join(',')})`,
    })),
  ],
  value: currentExample.id,
  onChange: (id) => {
    loadExample(id);
    regenerateOrbits(depth);
    rebuildMesh(true);
    updateUI();
  },
});
const exMeta = panel.text({ variant: 'meta' });

panel.separator();

const slDepth = panel.slider({
  label: 'depth N',
  min: 3, max: 16, step: 1, value: depth,
  onChange: (v) => {
    depth = v;
    regenerateOrbits(v);
    rebuildMesh(false);
    updateUI();
  },
});

panel.slider({
  label: 'ball radius',
  min: 0.0005, max: 0.05, step: 0.0005, value: DEFAULT_RADIUS,
  format: (v) => v.toFixed(4),
  event: 'input',
  onChange: (v) => { uniforms.uRadius.value = v; },
});

const DEFAULT_FOV = app.camera.fov;
const slFov = panel.slider({
  label: 'fov',
  min: 0.5, max: 90, step: 0.5, value: DEFAULT_FOV,
  format: (v) => `${v}°`,
  event: 'input',
  onChange: (v) => {
    app.camera.fov = v;
    app.camera.updateProjectionMatrix();
  },
});

panel.separator();

const selView = panel.select({
  label: 'view',
  options: [
    { value: 'circles', label: 'two round circles (angle-doubled RP¹s)' },
    { value: 'affine',  label: 'affine ruling parameters v₂, v₃ on two lines' },
  ],
  value: currentView,
  onChange: (v) => {
    currentView = v;
    rebuildMesh(true);
    updateUI();
  },
});

const selDraw = panel.select({
  label: 'draw as',
  options: [
    { value: 'points', label: 'points' },
    { value: 'ticks',  label: `radial ticks (${TICK_INNER} → ${TICK_OUTER})` },
  ],
  value: drawStyle,
  onChange: (v) => {
    drawStyle = v as typeof drawStyle;
    rebuildMesh(true);
    updateUI();
  },
});

panel.select({
  label: 'color by',
  options: [
    { value: '0', label: 'grayscale' },
    { value: '1', label: 'last letter (g_n)' },
    { value: '2', label: '2nd-to-last letter (g_{n−1})' },
    { value: '3', label: '3rd-to-last letter (g_{n−2})' },
    { value: '4', label: '4th-to-last letter (g_{n−3})' },
    { value: '5', label: '5th-to-last letter (g_{n−4})' },
  ],
  value: '0',
  onChange: (v) => {
    colorDepth = parseInt(v, 10);
    rebuildMesh(false);
    updateUI();
  },
});

panel.button({
  label: 'reset',
  onClick: () => {
    depth = DEFAULT_DEPTH;
    slDepth.set(DEFAULT_DEPTH);
    currentView = DEFAULT_VIEW;
    selView.set(DEFAULT_VIEW);
    drawStyle = 'points';
    selDraw.set('points');
    slFov.set(DEFAULT_FOV);
    app.camera.fov = DEFAULT_FOV;
    app.camera.updateProjectionMatrix();
    const first = examples().find((e) => e.id === 'o22-schottky-pair')!.id;
    selExample.set(first);
    loadExample(first);
    regenerateOrbits(depth);
    rebuildMesh(true);
    updateUI();
  },
});

const modeEl  = panel.text({ variant: 'mode' });
const statsEl = panel.text({ variant: 'stats' });

panel.button({
  label: 'screenshot',
  onClick: () => {
    app.screenshot(
      `o22-flag-manifold-${currentExample.id}_${currentView}` +
      `${drawStyle === 'ticks' ? '-ticks' : ''}_${stats.kept}pts_${shotTimestamp()}.png`,
    );
  },
});

panel.separator();

panel.button({
  label: 'copy view JSON for offline render',
  onClick: exportView,
});
const exportStatus = panel.text({ variant: 'meta' });

function shotTimestamp(): string {
  return new Date().toISOString().replace(/[-:]|\..*/g, '').replace('T', '-');
}

function updateUI(): void {
  statsEl.text(
    `${stats.totalWords.toLocaleString()} words (${currentOrbits.length} seed${currentOrbits.length === 1 ? '' : 's'}), ` +
    `${stats.kept.toLocaleString()} drawn`,
  );
  modeEl.text(`view: ${embeddingFor(currentView).pretty}`);
  exMeta.html(`${currentExample.description}<br>${seedNote}`);
}

// ─── Export view for offline render ─────────────────────────────────────────
// Same ViewPreset shape as the quadric demo's; `view` is 'circles' | 'affine'.

async function exportView(): Promise<void> {
  const bundle: ViewPreset = {
    exampleId:    currentExample.id,
    previewDepth: depth,
    colorScheme:  schemeForColorDepth(colorDepth).name,
    view:         currentView,
    camera:       cameraSpecFromApp(app),
    viewport:     viewportFromApp(app),
  };
  await saveViewPreset('o22-flag-manifold', bundle, (msg, ok) =>
    exportStatus.flash(msg, 2500, ok ? '#9ec79e' : '#d9a55c'));
}

updateUI();

app.start();
