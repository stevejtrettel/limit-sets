/**
 * Offline density render of an O(2,2) limit set on Iso₂ = the two ruling
 * circles — a thin plugin over scripts/render/renderDriver.ts, walking the
 * CIRCLE-COORDINATE action (src/examples/o22/rulings.ts): state = a point of
 * one RP¹ plus which circle, one 2×2 product per orbit step.
 *
 *   node scripts/render/o22-flag-manifold.ts                          # schottky pair, both circles
 *   node scripts/render/o22-flag-manifold.ts o22-demo 12
 *   node scripts/render/o22-flag-manifold.ts o22-schottky-pair 14 --view affine
 *   node scripts/render/o22-flag-manifold.ts o22-schottky-pair 13 --draw ticks
 *
 * `--view circles` (default) draws each RP¹ as a round circle via angle
 * doubling (A left, B right); `--view affine` plots the notebook's v₂/v₃
 * ruling parameters on two horizontal lines. Ruling-preserving groups need
 * one seed per circle (an orbit can never switch circles), so the seed
 * finder returns up to two basepoints and the driver streams both; the
 * carrier circles/lines are painted as light-gray overlay so the limit set
 * reads as what it is — a closed subset of two circles.
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { runRender } from './renderDriver.ts';
import type { O22Example } from '../../src/examples/o22/catalog.ts';
import { resolveO22Example } from '../../src/examples/o22/fromHypergeometric.ts';
import {
  makeRulingCircleAction, seedRulingCircles, type RulingCircleAction,
  rulingCirclesEmbedding, rulingAffineEmbedding, TAG_A, TAG_B,
} from '../../src/examples/o22/rulings.ts';
import { paletteForScheme } from '../../src/examples/o22/palette.ts';
import type { ViewPreset } from '../../src/examples/o22/viewPreset.ts';
import { composeProjector } from '../../src/core/scene.ts';
import { channelView, type Accumulator } from '../../src/render/accumulator.ts';
import type { Camera } from '../../src/core/camera.ts';

const VIEWS = ['circles', 'affine'] as const;
type View = (typeof VIEWS)[number];

/** The view is part of the MATHEMATICS of the picture, so it resolves here:
 *  `--view` wins, else the demo's exported preset's view, else circles. */
function resolveView(): View {
  const args = process.argv.slice(2);
  const i = args.indexOf('--view');
  if (i >= 0 && i + 1 < args.length) {
    const v = args[i + 1] as View;
    if (!VIEWS.includes(v)) {
      throw new Error(`--view must be one of ${VIEWS.join(' | ')}, got '${v}'`);
    }
    return v;
  }
  if (!args.includes('--no-preset')) {
    const p = fileURLToPath(new URL('../../outputs/presets/o22-flag-manifold-view-preset.json', import.meta.url));
    if (existsSync(p)) {
      try {
        const preset = JSON.parse(readFileSync(p, 'utf8')) as ViewPreset;
        if (VIEWS.includes(preset.view as View)) return preset.view as View;
      } catch { /* driver reports malformed presets */ }
    }
  }
  return 'circles';
}

/** `--draw ticks` draws each orbit point as a radial line segment (radius /
 *  line-offset 0.5 → 1.5 through the point) instead of a dot — sparse limit
 *  sets read as sprays of spokes.
 *
 *  In the circles view, ticks are rendered the FAST way: the DFS accumulates
 *  plain points on the carrier circles (one deposit per node), and the
 *  accumulator is rewritten afterwards, one density-weighted tick per occupied
 *  pixel — the tick picture is a 1D angular density swept radially, so this is
 *  the same image at point-render speed (~50× faster than drawing every
 *  node's segment). `--draw ticks-direct` keeps the per-node segment walk for
 *  parity checking (see scripts/tests/o22-ticks-parity-gates.ts); the affine
 *  view always uses the direct walk. */
function resolveDraw(): 'points' | 'ticks' | 'ticks-direct' {
  const args = process.argv.slice(2);
  const i = args.indexOf('--draw');
  if (i >= 0 && i + 1 < args.length) {
    const v = args[i + 1];
    if (v !== 'points' && v !== 'ticks' && v !== 'ticks-direct') {
      throw new Error(`--draw must be points | ticks | ticks-direct, got '${v}'`);
    }
    return v;
  }
  return 'points';
}

const view = resolveView();
const draw = resolveDraw();
const TICK_INNER = 0.5, TICK_OUTER = 1.5;
/** Circle separation, pinned here because redistributeTicks needs the centers
 *  in scene coordinates (must match what embeddingAt passes down). */
const SEP = 1.75;

/** Fast ticks: accumulate points, redistribute post-DFS (circles view only —
 *  the affine view and `ticks-direct` walk every node's segment). */
const fastTicks = draw === 'ticks' && view === 'circles';
const directTicks = draw === 'ticks-direct' || (draw === 'ticks' && view === 'affine');

const embeddingAt = (r: number) =>
  view === 'circles' ? rulingCirclesEmbedding({ separation: SEP, radius: r }) : rulingAffineEmbedding({ lineOffset: r });
const embedding = embeddingAt(1);
const tickPair = [embeddingAt(TICK_INNER), embeddingAt(TICK_OUTER)] as const;

/**
 * The fast-ticks rewrite: the DFS accumulated one POINT per orbit node on the
 * carrier circles; replace that in place with one radial tick per occupied
 * pixel, weighted by the pixel's accumulated density. Same rasterization as
 * the direct segment walk (nearest-pixel steps over the same endpoints), so
 * the image matches ticks-direct up to sub-pixel angle quantization.
 *
 * Also logs per-circle pixel occupancy — the quantitative readout for
 * thin-vs-arithmetic experiments: a Cantor (thin) angular support saturates
 * as depth grows, while a dense (arithmetic) one keeps filling in.
 */
function redistributeTicks(ctx: {
  acc: Accumulator; imgW: number; imgH: number; camera: Camera; log: (s: string) => void;
}): void {
  const { acc, imgW, imgH, camera, log } = ctx;
  // projectDepth: unclipped (centers may fall outside a preset frame).
  const cA = camera.projectDepth(-SEP, 0, 0), cB = camera.projectDepth(SEP, 0, 0);
  if (!cA || !cB) throw new Error('redistributeTicks: circle centers do not project');
  const occupied = [0, 0];
  const span = TICK_OUTER - TICK_INNER;
  for (let c = 0; c < acc.channels; c++) {
    const data = channelView(acc, c);
    const src: number[] = [];
    for (let i = 0; i < data.length; i++) if (data[i] !== 0) src.push(i, data[i]);
    data.fill(0);
    for (let k = 0; k < src.length; k += 2) {
      const x = src[k] % imgW, y = (src[k] / imgW) | 0, w = src[k + 1];
      const dA = (x - cA.px) ** 2 + (y - cA.py) ** 2;
      const dB = (x - cB.px) ** 2 + (y - cB.py) ** 2;
      const ctr = dA <= dB ? cA : cB;
      if (c === 0) occupied[dA <= dB ? 0 : 1]++;
      const vx = x - ctr.px, vy = y - ctr.py;
      const steps = Math.ceil(Math.max(Math.abs(vx), Math.abs(vy)) * span);
      for (let s = 0; s <= steps; s++) {
        const t = TICK_INNER + span * (steps === 0 ? 0 : s / steps);
        const px = Math.round(ctr.px + t * vx), py = Math.round(ctr.py + t * vy);
        if (px >= 0 && px < imgW && py >= 0 && py < imgH) data[py * imgW + px] += w;
      }
    }
  }
  log(`  tick occupancy: circle A ${occupied[0]} px, circle B ${occupied[1]} px`);
}

/** Dense sample states along both carrier circles (affine view: the window
 *  |t| ≤ 3 of both lines) — used to pin the auto-frame and paint the overlay. */
function carrierStates(samples: number): Float64Array[] {
  const states: Float64Array[] = [];
  for (const tag of [TAG_A, TAG_B]) {
    for (let k = 0; k < samples; k++) {
      if (view === 'circles') {
        const th = (Math.PI * k) / samples;               // RP¹: half turn suffices
        states.push(Float64Array.of(Math.cos(th), Math.sin(th), tag));
      } else {
        states.push(Float64Array.of(-3 + (6 * k) / (samples - 1), 1, tag));
      }
    }
  }
  return states;
}

await runRender<O22Example>({
  family: 'o22-flag-manifold',
  defaultExampleId: 'o22-schottky-pair',
  defaultDepth: 12,
  resolveExample: (id) => resolveO22Example(id),
  exampleId: (e) => e.id,
  banner: (e) => `${e.label}  view=${view}  draw=${draw}`,
  variant: () => (draw === 'points' ? view : `${view}-${draw}`),
  extraValueFlags: ['--view', '--draw'],

  makeAction: (e) => makeRulingCircleAction(e.generators, e.involutions, e.labels),
  findSeed: (action, e) => {
    const { basepoints, note } = seedRulingCircles(
      action as RulingCircleAction, { word: e.rulingFallbackWord },
    );
    if (basepoints.length === 0) throw new Error(`no seedable circle for '${e.id}': ${note}`);
    return { basepoint: basepoints[0], extraBasepoints: basepoints.slice(1), note };
  },

  paletteForScheme,
  fitEmbedding: () => embedding,
  presetEmbedding: () => embedding,
  segmentEmbeddings: () => (directTicks ? tickPair : null),
  transformAccumulator: (_e, ctx) => { if (fastTicks) redistributeTicks(ctx); },
  autofitExtras: (emb) => {
    // Carrier circles/lines, plus the outer tick ends in tick mode, so the
    // auto-frame contains everything that will be drawn.
    const states = carrierStates(64);
    const embs = draw === 'points' ? [emb] : [emb, tickPair[1]];
    const out = new Float64Array(states.length * embs.length * 3);
    let kept = 0;
    for (const e of embs) {
      for (const s of states) if (e.embed(s, 0, out, kept * 3)) kept++;
    }
    return out.subarray(0, kept * 3);
  },

  // Paint the carrier circles (or affine lines) under the limit set: light
  // gray, only where the pixel is still background, so density is never
  // occluded.
  overlay: (ctx) => {
    const project = composeProjector(ctx.embedding, ctx.camera);
    for (const s of carrierStates(8192)) {
      const p = project(s, 0);
      if (!p) continue;
      const px = Math.round(p.px), py = Math.round(p.py);
      if (px < 0 || px >= ctx.imgW || py < 0 || py >= ctx.imgH) continue;
      const i = (py * ctx.imgW + px) * 4;
      if (ctx.rgba[i] >= 245 && ctx.rgba[i + 1] >= 245 && ctx.rgba[i + 2] >= 245) {
        ctx.rgba[i] = ctx.rgba[i + 1] = ctx.rgba[i + 2] = 205;
      }
    }
  },
});
