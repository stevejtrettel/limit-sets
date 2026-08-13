/**
 * O(2,2) — two pipelines over one group, sharing the demos/o42 wiring
 * (Stiefel walk with isotropy refinement → entry chart → view → instanced
 * spheres):
 *
 *   - QUADRIC views: states are isotropic LINES (k = 1) on the null quadric
 *     Iso₁(R^{2,2}) ⊂ RP³ ≅ RP¹×RP¹, the full flag variety; the chart is the
 *     two ruling coordinates (v₃, v₂) and limit sets are CURVES — the graph
 *     of the A↔B boundary correspondence.
 *   - Iso₂ views ('iso2-…'): states ARE isotropic 2-planes (k = 2), the
 *     direct flag-variety picture. ONE plane is seeded generically (gap-
 *     after-λ₂ word powered up on a generic 2-plane) and its single orbit is
 *     walked on Iso₂ = RP¹ ⊔ RP¹; each orbit point is classified into its
 *     circle at picture time and drawn on two round circles (or the two
 *     coordinate axes). One circle lights up for ruling-preserving groups,
 *     both when the group contains a swap.
 *
 * "copy view JSON" posts to /__save-view/o22 →
 * outputs/presets/o22-view-preset.json for the offline render.
 */

import * as THREE from 'three';
import { App } from '@/app/App';
import { ControlPanel } from '@/app/ControlPanel';
import { createSphereMaterial } from '@/app/instancedSpheres';
import { buildLimitSetMesh } from '@/app/limitSetMesh';
import { cameraSpecFromApp, viewportFromApp, saveViewPreset } from '@/app/viewExport';

import { examples, exampleById, type O22Example } from '@/examples/o22/catalog';
import {
  o22Actions, seedO22, o22RulingActions, seedO22Planes, type O22Actions,
} from '@/examples/o22/recipe';
import {
  makeIsotropicAxisEmbedding, fitIsotropicPCAEmbedding, makeRulingCircleEmbeddings,
  makeDisjointAxesEmbeddings, coordLabels, chartDim,
  makeIso2CirclesEmbedding, makeIso2AxesEmbedding,
} from '@/examples/o22/isotropicChart';
import { autofitCamera } from '@/app/autofit';
import { embedOrbit } from '@/core/scene';
import { defaultAxes } from '@/examples/o22/handwritten';
import { paletteForScheme } from '@/examples/o22/palette';
import type { ViewPreset } from '@/examples/o22/viewPreset';

import type { Seed } from '@/core/seed';
import type { SceneEmbedding } from '@/core/scene';
import { planeFromVectors } from '@/core/grassmannian';
import { generateOrbit, type Orbit } from '@/core/orbit';
import { schemeForColorDepth } from '@/render/colorScheme.ts';

const app = new App({ antialias: true });
app.scene.background = new THREE.Color(0xffffff);

const { material, uniforms } = createSphereMaterial();

const DEFAULT_DEPTH  = 10;
const DEFAULT_RADIUS = 0.01;

// ─── State ──────────────────────────────────────────────────────────────────

let currentExample!: O22Example;
let currentActions!: O22Actions;
let currentSeed!:    Seed;
let currentOrbit!:   Orbit;
let currentView!:    string;
/** One (embedding, orbit) pair per overlaid mesh: quadric views share the
 *  flag orbit; each plane view draws its OWN ruling-plane orbit. */
interface Draw { embedding: SceneEmbedding; orbit: Orbit }
let currentDraws: Draw[] = [];
let currentMeshes: (THREE.Mesh | null)[] = [];
let depth = DEFAULT_DEPTH;
let colorDepth = 0;
let stats = { kept: 0, totalWords: 0 };

// The Iso₂ pipeline (k = 2 states that ARE isotropic 2-planes; ONE generic
// seed, ONE orbit on the disconnected flag variety), built lazily per
// example/depth — only when a plane view asks.
let planeActionsCache: O22Actions | null = null;
let planeSeedCache: Seed | null = null;
let planeOrbitCache: Orbit | null = null;

function loadExample(id: string): void {
  currentExample = exampleById(id);
  currentActions = o22Actions(currentExample.generators, currentExample.involutions);
  planeActionsCache = null;
  planeSeedCache = null;
  planeOrbitCache = null;
  currentSeed = seedO22(currentActions, {
    fallbackWord: currentExample.seedFallbackWord,
    start: currentExample.seedStartVectors
      ? planeFromVectors(currentExample.seedStartVectors)
      : undefined,
  });
  console.log(
    `[o22-${currentExample.id}] seed: γ = ${currentSeed.name}, ` +
    `|λ₂| ≈ ${currentSeed.lambdaMax.toFixed(4)}, drift = ${currentSeed.drift.toExponential(2)}` +
    (currentSeed.fallback ? ' (FALLBACK word)' : ''),
  );
}

function regenerateOrbit(N: number): void {
  const t0 = performance.now();
  currentOrbit = generateOrbit(currentActions.planeAction, currentSeed.basepoint, N);
  planeOrbitCache = null;   // regenerate lazily at the new depth
  const t1 = performance.now();
  console.log(
    `[o22-${currentExample.id}] BFS depth=${N}  words=${currentOrbit.count}  (${(t1 - t0).toFixed(0)}ms)`,
  );
}

/** The orbit of ONE generically-seeded isotropic plane on Iso₂. */
function planeOrbit(): Orbit {
  planeActionsCache ??= o22RulingActions(currentExample.generators, currentExample.involutions);
  if (!planeSeedCache) {
    planeSeedCache = seedO22Planes(planeActionsCache, {
      fallbackWord: currentExample.rulingFallbackWord,
      maxLen: currentExample.rulingSeedMaxLen,
    });
    console.log(
      `[o22-${currentExample.id}] plane seed: γ = ${planeSeedCache.name}, ` +
      `drift = ${planeSeedCache.drift.toExponential(2)}` +
      (planeSeedCache.fallback ? ' (FALLBACK word)' : ''),
    );
  }
  return (planeOrbitCache ??=
    generateOrbit(planeActionsCache.planeAction, planeSeedCache.basepoint, depth));
}

const CIRCLE_R   = 1;
const CIRCLE_GAP = 0.3;

function rebuildDraws(): void {
  if (currentView === 'iso2-circles') {
    currentDraws = [{ embedding: makeIso2CirclesEmbedding(CIRCLE_R, CIRCLE_GAP), orbit: planeOrbit() }];
  } else if (currentView === 'iso2-axes') {
    currentDraws = [{ embedding: makeIso2AxesEmbedding(), orbit: planeOrbit() }];
  } else if (currentView === 'circles') {
    currentDraws = makeRulingCircleEmbeddings(CIRCLE_R, CIRCLE_GAP)
      .map((embedding) => ({ embedding, orbit: currentOrbit }));
  } else if (currentView === 'axes-disjoint') {
    currentDraws = makeDisjointAxesEmbeddings()
      .map((embedding) => ({ embedding, orbit: currentOrbit }));
  } else if (currentView === 'pca') {
    const fitted = fitIsotropicPCAEmbedding(currentOrbit);
    if (fitted) {
      currentDraws = [{ embedding: fitted, orbit: currentOrbit }];
    } else {
      console.warn('[o22] PCA fit found no chart points; falling back to default axes');
      currentDraws = [{ embedding: makeIsotropicAxisEmbedding(), orbit: currentOrbit }];
    }
  } else {
    currentDraws = [{
      embedding: makeIsotropicAxisEmbedding(currentView.split(',').map(Number)),
      orbit: currentOrbit,
    }];
  }
  rebuildGuides();
}

// ─── Guide lines (the picture is 2D; draw its frame) ────────────────────────
//
// Axis views get the coordinate axes as faint lines — each axis IS one ruling
// circle in chart coordinates — and the circles view gets the two circle
// outlines. Drawn slightly behind the z = 0 plane of the points.

let guideLines: THREE.Group | null = null;

function rebuildGuides(): void {
  if (guideLines) {
    app.scene.remove(guideLines);
    for (const child of guideLines.children) (child as THREE.Line).geometry.dispose();
    guideLines = null;
  }
  const mat = new THREE.LineBasicMaterial({ color: 0xd0d0d0 });
  const group = new THREE.Group();
  const line = (pts: THREE.Vector3[]): THREE.Line =>
    new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  if (currentView === 'circles' || currentView === 'iso2-circles') {
    for (const cx of [-(CIRCLE_R + CIRCLE_GAP / 2), CIRCLE_R + CIRCLE_GAP / 2]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 128; i++) {
        const t = (i / 128) * 2 * Math.PI;
        pts.push(new THREE.Vector3(cx + CIRCLE_R * Math.cos(t), CIRCLE_R * Math.sin(t), -0.002));
      }
      group.add(line(pts));
    }
  } else if (currentView !== 'pca') {
    const L = 100;
    const both = currentView === 'iso2-axes' || currentView === 'axes-disjoint' ||
      currentView.split(',').length >= 2;
    group.add(line([new THREE.Vector3(-L, 0, -0.002), new THREE.Vector3(L, 0, -0.002)]));
    if (both) {
      group.add(line([new THREE.Vector3(0, -L, -0.002), new THREE.Vector3(0, L, -0.002)]));
    }
  }
  if (group.children.length > 0) {
    app.scene.add(group);
    guideLines = group;
  }
}

/** One mesh per draw, overlaid (the circle views draw one mesh per ruling).
 *  The camera is fitted to the union of all embedded points; every o22
 *  picture is planar, so back off along z. */
function rebuildMesh(autofit: boolean): void {
  let keptTotal = 0;
  const meshes: (THREE.Mesh | null)[] = [];
  for (let i = 0; i < currentDraws.length; i++) {
    const { mesh, kept } = buildLimitSetMesh({
      app, material, embedding: currentDraws[i].embedding, orbit: currentDraws[i].orbit,
      colorDepth, paletteForScheme, previous: currentMeshes[i] ?? null, autofit: false,
    });
    meshes.push(mesh);
    keptTotal += kept;
  }
  for (let i = currentDraws.length; i < currentMeshes.length; i++) {
    const old = currentMeshes[i];
    if (old) { app.scene.remove(old); old.geometry.dispose(); }
  }
  currentMeshes = meshes;
  const distinctOrbits = [...new Set(currentDraws.map((d) => d.orbit))];
  stats = { kept: keptTotal, totalWords: distinctOrbits.reduce((s, o) => s + o.count, 0) };

  if (autofit && keptTotal > 0) {
    const pts = new Float64Array(keptTotal * 3);
    let n = 0;
    for (const d of currentDraws) {
      n += embedOrbit(d.embedding, d.orbit, pts.subarray(n * 3));
    }
    autofitCamera(app, pts, n, { dir: [0, 0, 1] });
  }
}

/** All coordinate combinations of sizes 1..min(3, dim), as 'i[,j[,k]]'
 *  values, largest first. The single-axis views matter here: each of the two
 *  chart coordinates is one RULING of the quadric — a component of the space
 *  of isotropic planes — so projecting to one axis shows that circle's limit
 *  set on its own. */
function viewOptions(): { value: string; label: string }[] {
  const dim = chartDim();
  const labels = coordLabels();
  const out: { value: string; label: string }[] = [];
  for (let size = Math.min(3, dim); size >= 1; size--) {
    const rec = (start: number, picked: number[]): void => {
      if (picked.length === size) {
        out.push({
          value: picked.join(','),
          label: `(${picked.map((a) => labels[a]).join(', ')})`,
        });
        return;
      }
      for (let a = start; a < dim; a++) rec(a + 1, [...picked, a]);
    };
    rec(0, []);
    if (size === Math.min(3, dim)) {
      out.push({ value: 'axes-disjoint', label: 'the rulings ON the axes (shadow of the flag orbit)' });
      out.push({ value: 'circles', label: 'two circles (shadow of the flag orbit)' });
      out.push({ value: 'iso2-circles', label: 'ONE plane orbit on Iso₂ — the two circles' });
      out.push({ value: 'iso2-axes', label: 'ONE plane orbit on Iso₂ — the two coordinates' });
    }
  }
  out.push({ value: 'pca', label: 'PCA of the chart cloud' });
  return out;
}

// ─── Startup (scaffold-aware) ───────────────────────────────────────────────

try {
  currentView = defaultAxes().join(',');
  loadExample(examples()[0].id);
  regenerateOrbit(depth);
  rebuildDraws();
  rebuildMesh(true);
} catch (e) {
  const div = document.createElement('div');
  div.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
    'background:#fff;color:#333;font:14px/1.6 monospace;white-space:pre-wrap;padding:2em;z-index:10';
  div.textContent =
    'o22 demo is scaffolded but its hand-written input is not filled in yet.\n\n' +
    `${String(e)}\n\n` +
    'Fill in src/examples/o22/handwritten.ts (run node scripts/tests/o22-gates.ts ' +
    'for the checklist), then reload.';
  document.body.appendChild(div);
  throw e;
}

// ─── HUD ────────────────────────────────────────────────────────────────────

const panel = new ControlPanel({ title: 'O(2,2) — isotropic Grassmannian' });

const selExample = panel.select({
  label: 'example',
  options: examples().map((e) => ({ value: e.id, label: e.label })),
  value: currentExample.id,
  onChange: (id) => {
    loadExample(id);
    regenerateOrbit(depth);
    rebuildDraws();
    rebuildMesh(true);
    updateUI();
  },
});
const exMeta = panel.text({ variant: 'meta' });

panel.separator();

const slDepth = panel.slider({
  label: 'depth N',
  min: 3, max: 14, step: 1, value: depth,
  onChange: (v) => {
    depth = v;
    regenerateOrbit(v);
    if (currentView === 'pca') rebuildDraws();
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
  label: 'chart view',
  options: viewOptions(),
  value: currentView,
  onChange: (v) => {
    currentView = v;
    rebuildDraws();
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
    currentView = defaultAxes().join(',');
    selView.set(currentView);
    slFov.set(DEFAULT_FOV);
    app.camera.fov = DEFAULT_FOV;
    app.camera.updateProjectionMatrix();
    selExample.set(examples()[0].id);
    loadExample(examples()[0].id);
    regenerateOrbit(depth);
    rebuildDraws();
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
      `o22-${currentExample.id}_${viewLabel()}_${stats.kept}pts_${shotTimestamp()}.png`,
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

function viewLabel(): string {
  return currentDraws.map((d) => d.embedding.label).join('+');
}

function updateUI(): void {
  statsEl.text(
    `${stats.totalWords.toLocaleString()} words, ` +
    `${stats.kept.toLocaleString()} drawn`,
  );
  modeEl.text(`view: ${currentDraws.map((d) => d.embedding.pretty).join(' ⊔ ')}`);
  exMeta.html(
    `${currentExample.description}<br>` +
    `γ = ${currentSeed.name}, |λ₂| ≈ ${currentSeed.lambdaMax.toFixed(4)}`,
  );
}

// ─── Export view for offline render ─────────────────────────────────────────

async function exportView(): Promise<void> {
  const bundle: ViewPreset = {
    exampleId:    currentExample.id,
    previewDepth: depth,
    colorScheme:  schemeForColorDepth(colorDepth).name,
    view:         currentView,
    camera:       cameraSpecFromApp(app),
    viewport:     viewportFromApp(app),
  };
  await saveViewPreset('o22', bundle, (msg, ok) =>
    exportStatus.flash(msg, 2500, ok ? '#9ec79e' : '#d9a55c'));
}

updateUI();

app.start();
