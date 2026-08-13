/**
 * O(4,2) — limit sets in the isotropic Grassmannian Iso₂(R^{4,2}).
 *
 * The first non-projective flag manifold in the codebase: orbit states are
 * 2-planes in R⁶ (column-stacked 6×2 Stiefel frames, see core/grassmannian),
 * not vectors. The groups are the 154 degree-6 hypergeometric monodromy
 * groups of the atlas table 'd6-o42', each conjugated into O(Q) from its
 * exact invariant form (examples/o42/fromHypergeometric) and walked as the
 * free product {T, B} with T = B·A⁻¹ an involution. Pipeline:
 *   1. seed: shortest P₂-proximal word (gap after λ₂, certified from the
 *      char-poly spectrum of the VECTOR action), subspace-iterated to its
 *      attracting isotropic 2-plane
 *   2. walk the non-backtracking word tree with the plane action (Stiefel
 *      normalize + per-step isotropy refinement)
 *   3. embed: affine chart X·B⁻¹ at span(e₅, e₆) → five isotropic coordinates
 *      (M₃₁, M₃₂, M₄₁, M₄₂, M₁₁) ∈ R⁵ → an axis triple or PCA fit → R³
 *   4. instanced spheres + autofit camera
 *
 * "copy view JSON" posts to /__save-view/o42 →
 * outputs/presets/o42-view-preset.json for the offline render. (The demo
 * directory was renamed o42 → o42-flag-manifold; the group tag 'o42' is a
 * STABLE identifier — presets key off it — and keeps the old name, like the
 * renamed james-marit demo's 'james-marit-new'.)
 */

import * as THREE from 'three';
import { App } from '@/app/App';
import { ControlPanel } from '@/app/ControlPanel';
import { createSphereMaterial } from '@/app/instancedSpheres';
import { buildLimitSetMesh } from '@/app/limitSetMesh';
import { cameraSpecFromApp, viewportFromApp, saveViewPreset } from '@/app/viewExport';

import { o42ActionsFromAlphabet, seedO42, type O42Actions } from '@/examples/o42/recipe';
import {
  hypergeometricO42Examples, buildHypergeometricO42,
} from '@/examples/o42/fromHypergeometric';
import {
  companionPairAlphabet, WALK_LABELS, WALK_FALLBACK,
} from '@/examples/hypergeometric/recipe';
import type { AtlasExample } from '@/examples/hypergeometric/atlasCatalog';
import {
  makeIsotropicAxisEmbedding, fitIsotropicPCAEmbedding, ISO_COORD_LABELS, DEFAULT_AXES,
} from '@/examples/o42/isotropicChart';
import { paletteForScheme } from '@/examples/o42/palette';
import type { ViewPreset } from '@/examples/o42/viewPreset';

import { wordEigenvalues, type Seed } from '@/core/seed';
import { complexAbs } from '@/core/linalg';
import type { SceneEmbedding } from '@/core/scene';
import { generateOrbit, type Orbit } from '@/core/orbit';
import { schemeForColorDepth } from '@/render/colorScheme.ts';

const app = new App({ antialias: true });
app.scene.background = new THREE.Color(0xffffff);

const { material, uniforms } = createSphereMaterial();

// ─── The groups ─────────────────────────────────────────────────────────────

const EXAMPLES: readonly AtlasExample[] = hypergeometricO42Examples();

function exampleById(id: string): AtlasExample {
  const e = EXAMPLES.find((x) => x.id === id);
  if (!e) throw new Error(`unknown d6-o42 example '${id}'`);
  return e;
}

/** Build one group's actions + seed: conjugate the companion pair into O(Q)
 *  (cached inside fromHypergeometric), walk the free product {T, B}. */
function buildExample(e: AtlasExample): { actions: O42Actions; seed: Seed } {
  const g = buildHypergeometricO42(e.id);
  const actions = o42ActionsFromAlphabet(companionPairAlphabet(g.A, g.B, 'free-product'));
  const seed = seedO42(actions, {
    labels: WALK_LABELS['free-product'],
    fallbackWord: WALK_FALLBACK['free-product'],
  });
  return { actions, seed };
}

const DEFAULT_EXAMPLE_ID = EXAMPLES[0].id;
// Free-product tree: 3 first letters, 2 continuations each → 3·2^{N−1} leaves.
const DEFAULT_DEPTH      = 12;   // ≈ 12k words, live-OK
const DEPTH_MIN          = 6;
const DEPTH_MAX          = 15;
const DEFAULT_RADIUS     = 0.01;
const DEFAULT_VIEW       = DEFAULT_AXES.join(',');   // '0,2,4' = (M₃₁, M₄₁, M₁₁)

// ─── State ──────────────────────────────────────────────────────────────────

let currentExample!: AtlasExample;
let currentActions!: O42Actions;
let currentSeed!:    Seed;
/** |λ₂|, |λ₃| of the seed word γ (true spectrum, from the vector action) —
 *  their ratio is the P₂-proximality gap subspace iteration converged under. */
let currentGap!:     { l2: number; l3: number };
let currentOrbit!:   Orbit;
let currentView     = DEFAULT_VIEW;
let currentEmbedding!: SceneEmbedding;
let currentMesh: THREE.Mesh | null = null;
let depth = DEFAULT_DEPTH;
let colorDepth = 0;
let stats = { kept: 0, totalWords: 0 };

function loadExample(id: string): void {
  currentExample = exampleById(id);
  const { actions, seed } = buildExample(currentExample);
  currentActions = actions;
  currentSeed = seed;
  const m = wordEigenvalues(actions.vecAction, seed.word).map(complexAbs);
  currentGap = { l2: m[1], l3: m[2] };
  console.log(
    `[o42-${id}] seed: γ = ${currentSeed.name}, ` +
    `|λ₂| ≈ ${currentGap.l2.toFixed(4)}, |λ₃| ≈ ${currentGap.l3.toFixed(4)} ` +
    `(gap ${(currentGap.l2 / currentGap.l3).toFixed(2)}×), ` +
    `drift = ${currentSeed.drift.toExponential(2)}` +
    (currentSeed.fallback ? ' (FALLBACK word)' : ''),
  );
}

function regenerateOrbit(N: number): void {
  const t0 = performance.now();
  currentOrbit = generateOrbit(currentActions.planeAction, currentSeed.basepoint, N);
  const t1 = performance.now();
  console.log(
    `[o42-${currentExample.id}] BFS depth=${N}  words=${currentOrbit.count}  (${(t1 - t0).toFixed(0)}ms)`,
  );
}

/** Rebuild the embedding from the current view name ('i,j,k' axes or 'pca').
 *  PCA fits on the CURRENT orbit, so call after regenerateOrbit. */
function rebuildEmbedding(): void {
  if (currentView === 'pca') {
    const fitted = fitIsotropicPCAEmbedding(currentOrbit);
    if (fitted) { currentEmbedding = fitted; return; }
    console.warn('[o42] PCA fit found no chart points; falling back to default axes');
    currentEmbedding = makeIsotropicAxisEmbedding(DEFAULT_AXES);
    return;
  }
  const axes = currentView.split(',').map(Number) as unknown as [number, number, number];
  currentEmbedding = makeIsotropicAxisEmbedding(axes);
}

function rebuildMesh(autofit: boolean): void {
  const { mesh, kept } = buildLimitSetMesh({
    app, material, embedding: currentEmbedding, orbit: currentOrbit,
    colorDepth, paletteForScheme, previous: currentMesh, autofit,
  });
  currentMesh = mesh;
  stats = { kept, totalWords: currentOrbit.count };
}

// ─── Initial load ───────────────────────────────────────────────────────────

loadExample(DEFAULT_EXAMPLE_ID);
regenerateOrbit(depth);
rebuildEmbedding();
rebuildMesh(true);

// ─── HUD ────────────────────────────────────────────────────────────────────

const panel = new ControlPanel({ title: 'O(4,2) — isotropic Grassmannian' });

/** Group dropdown, atlas-viewer convention: options labelled by β with the
 *  citation №n trailing, banded into blocks by α. */
const selExample = panel.select({
  label: 'group',
  options: EXAMPLES.map((e) => ({
    value: e.id,
    label: `β = (${e.beta.join(', ')})   ${e.label}`,
    group: `α = (${e.alpha.join(', ')})`,
  })),
  value: DEFAULT_EXAMPLE_ID,
  onChange: (id) => {
    loadExample(id);
    regenerateOrbit(depth);
    rebuildEmbedding();
    rebuildMesh(true);
    updateUI();
  },
});
const exMeta = panel.text({ variant: 'meta' });

panel.separator();

const slDepth = panel.slider({
  label: 'depth N',
  min: DEPTH_MIN, max: DEPTH_MAX, step: 1, value: depth,
  onChange: (v) => {
    depth = v;
    regenerateOrbit(v);
    if (currentView === 'pca') rebuildEmbedding();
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

// All C(5,3) = 10 axis triples of the five chart coordinates, plus PCA.
const VIEW_OPTIONS: { value: string; label: string }[] = [];
for (let i = 0; i < 5; i++) {
  for (let j = i + 1; j < 5; j++) {
    for (let k = j + 1; k < 5; k++) {
      VIEW_OPTIONS.push({
        value: `${i},${j},${k}`,
        label: `(${ISO_COORD_LABELS[i]}, ${ISO_COORD_LABELS[j]}, ${ISO_COORD_LABELS[k]})`,
      });
    }
  }
}
VIEW_OPTIONS.push({ value: 'pca', label: 'PCA of the chart cloud' });

const selView = panel.select({
  label: 'R⁵ → R³ view',
  options: VIEW_OPTIONS,
  value: DEFAULT_VIEW,
  onChange: (v) => {
    currentView = v;
    rebuildEmbedding();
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
    slFov.set(DEFAULT_FOV);
    app.camera.fov = DEFAULT_FOV;
    app.camera.updateProjectionMatrix();
    selExample.set(DEFAULT_EXAMPLE_ID);
    loadExample(DEFAULT_EXAMPLE_ID);
    regenerateOrbit(depth);
    rebuildEmbedding();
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
      `o42-${currentExample.id}_${currentEmbedding.label}_${stats.kept}pts_${shotTimestamp()}.png`,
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
    `${stats.totalWords.toLocaleString()} words, ` +
    `${stats.kept.toLocaleString()} in chart`,
  );
  modeEl.text(`view: ${currentEmbedding.pretty}`);
  exMeta.html(
    `Hypergeometric monodromy ${currentExample.label} — α = (${currentExample.alpha.join(', ')}), ` +
    `β = (${currentExample.beta.join(', ')}). Conjugated into O(Q) from its exact ` +
    `invariant form; free-product walk {T, B}, T = B·A⁻¹.<br>` +
    `γ = ${currentSeed.name}, |λ₂| ≈ ${currentGap.l2.toFixed(4)}, ` +
    `|λ₃| ≈ ${currentGap.l3.toFixed(4)} (gap ${(currentGap.l2 / currentGap.l3).toFixed(2)}×)` +
    (currentSeed.fallback ? ' <b>(fallback word — no certified proximal found)</b>' : ''),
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
  await saveViewPreset('o42', bundle, (msg, ok) =>
    exportStatus.flash(msg, 2500, ok ? '#9ec79e' : '#d9a55c'));
}

updateUI();

app.start();
