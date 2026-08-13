/**
 * The isotropic chart of Iso₁(R^{2,2}) as SceneEmbeddings — a thin binding of
 * the generic entry-chart machine (core/entryChart) to this family's
 * hand-written spec (./handwritten.ts).
 *
 * All accessors are lazy (the chart is built on first use). The flag manifold
 * is the null QUADRIC (isotropic lines, k = 1, ≅ RP¹×RP¹) and its chart is
 * 2-dimensional — the two ruling coordinates (v₃, v₂) — so the picture lives
 * in a plane, with the third dimension zero-padded (the shared convention of
 * chart.ts and core/entryChart).
 */

import type { SceneEmbedding } from '../../core/scene.ts';
import type { Orbit } from '../../core/orbit.ts';
import { makeEntryChart, type EntryChart } from '../../core/entryChart.ts';
import { makeIsotropyResidual, EPS_PLANE_CHART } from '../../core/grassmannian.ts';
import {
  formO22, isoChartSpec, defaultAxes, rulingChartSpec, classifyRulingPlane,
  type Ruling,
} from './handwritten.ts';

let chartCache: EntryChart | null = null;
function chart(): EntryChart {
  if (!chartCache) chartCache = makeEntryChart(isoChartSpec());
  return chartCache;
}

export function stateDim(): number { return chart().stateDim; }
export function chartDim(): number { return chart().dim; }
export function coordLabels(): readonly string[] { return chart().spec.labels; }
export function chartDenomRows(): readonly number[] { return chart().spec.denomRows; }

/** The chart map Iso₂ → R^dim as a reusable per-point function; false =
 *  chart-singular, skip. */
export const makeIsotropicCoords = (eps: number = EPS_PLANE_CHART) =>
  chart().makeCoords(eps);

let residualCache: ((buf: Float64Array, off?: number) => number) | null = null;
/** max |XᵀQX| of the state — 0 iff the line/plane is isotropic. */
export function isotropyResidual(buf: Float64Array, off = 0): number {
  if (!residualCache) residualCache = makeIsotropyResidual(formO22(), isoChartSpec().k);
  return residualCache(buf, off);
}

/** Axis view of the chart (≤3 coordinate indices; default from handwritten). */
export const makeIsotropicAxisEmbedding = (
  axes?: readonly number[], eps: number = EPS_PLANE_CHART,
): SceneEmbedding => chart().axisEmbedding(axes ?? defaultAxes(), eps);

/** PCA view of the orbit's chart cloud (null if no point lies in the chart). */
export const fitIsotropicPCAEmbedding = (
  orbit: Orbit, eps: number = EPS_PLANE_CHART,
): SceneEmbedding | null => chart().fitPCAEmbedding(orbit, eps);

/**
 * The rulings as ACTUAL circles — Iso₂'s two components drawn disjointly.
 * Each chart coordinate is one circle of isotropic planes; this view wraps a
 * coordinate onto a round circle via the RP¹ double-angle map
 * θ = 2·atan2(p, q) on a PROJECTIVE pair — so the chart's point at infinity
 * is just another point of the circle and no orbit state is ever skipped
 * (unlike the affine views). The pairs, using the quadric identity
 * v₁v₄ = v₂v₃: coordinate v₃ = [v₃ : v₄] = [v₁ : v₂] and coordinate
 * v₂ = [v₂ : v₄] = [v₁ : v₃] (second form when the first degenerates; both
 * cannot vanish on a unit state).
 *
 * Returns one embedding per circle (v₃'s centred left, v₂'s right); each
 * orbit state appears once on EACH, so the demo overlays both meshes.
 */
/**
 * The rulings laid ON the coordinate axes — the literal "space of isotropic
 * planes" picture: each orbit state contributes one point per ruling, the
 * ruling-B plane at (v₃, 0) on the x-axis and the ruling-A plane at (0, v₂)
 * on the y-axis. Each axis (plus its point at infinity) is one circle of
 * Iso₂. Note what this view forgets relative to the (v₃, v₂) scatter: the
 * PAIRING — which x goes with which y — i.e. the graph of the A↔B
 * correspondence; the axes picture is that graph's pair of shadows.
 */
export function makeDisjointAxesEmbeddings(): [SceneEmbedding, SceneEmbedding] {
  const make = (coord: 0 | 1): SceneEmbedding => {
    const coordsOf = chart().makeCoords();
    const c = new Float64Array(2);
    return {
      stateDim: stateDim(),
      label: coord === 0 ? 'iso-xaxis-v3' : 'iso-yaxis-v2',
      pretty: coord === 0 ? 'the v₃ ruling on the x-axis' : 'the v₂ ruling on the y-axis',
      embed(buf, off, out, outOff): boolean {
        if (!coordsOf(buf, off, c, 0)) return false;
        out[outOff]     = coord === 0 ? c[0] : 0;
        out[outOff + 1] = coord === 0 ? 0 : c[1];
        out[outOff + 2] = 0;
        return true;
      },
    };
  };
  return [make(0), make(1)];
}

// ─── The Iso₂ pipeline: ONE plane's orbit on the flag variety ───────────────
//
// Everything below consumes 4×2 PLANE states from `o22RulingActions` — a
// state IS an isotropic 2-plane, a point of the disconnected flag variety
// Iso₂ ≅ RP¹ ⊔ RP¹. The single generically-seeded orbit is classified per
// point into its component (`classifyRulingPlane`) at picture time; the
// views above instead consume k = 1 LINE states of the quadric.

const rulingCache: Partial<Record<Ruling, EntryChart>> = {};
function rulingChart(family: Ruling): EntryChart {
  return (rulingCache[family] ??= makeEntryChart(rulingChartSpec(family)));
}

/** State dimension of the plane pipeline (4×2 column-stacked = 8). */
export function rulingStateDim(): number { return rulingChart('A').stateDim; }

/** One component's reference chart as a per-point map (one coordinate);
 *  false = wrong component or the circle's point at infinity. Used by the
 *  gates to cross-check the classifier; the pictures classify instead. */
export const makeRulingPlaneCoords = (
  family: Ruling, eps: number = EPS_PLANE_CHART,
) => rulingChart(family).makeCoords(eps);

/**
 * Iso₂ = RP¹ ⊔ RP¹ drawn as two round circles (ruling B centred left, A
 * right — matching the quadric convention that v₃ is x and v₂ is y). Each
 * orbit point is CLASSIFIED into its component and placed by the RP¹
 * double-angle map θ = 2·atan2(p, q) on its projective coordinate. Nothing
 * is skipped — infinity is just another circle point — so a lattice factor
 * honestly fills its whole circle; a ruling-preserving group lights up one
 * circle, a group with a swap both.
 */
export function makeIso2CirclesEmbedding(radius = 1, gap = 0.3): SceneEmbedding {
  const cx = radius + gap / 2;
  return {
    stateDim: rulingStateDim(),
    label: 'iso2-circles',
    pretty: 'one plane orbit on the two circles of Iso₂',
    embed(buf, off, out, outOff): boolean {
      const { family, p, q } = classifyRulingPlane(buf, off);
      const th = 2 * Math.atan2(p, q);
      out[outOff]     = (family === 'B' ? -cx : cx) + radius * Math.cos(th);
      out[outOff + 1] = radius * Math.sin(th);
      out[outOff + 2] = 0;
      return true;
    },
  };
}

/**
 * The affine encoding of the same picture — the "two coordinates" of the
 * disjoint union: a ruling-B plane at (t, 0) on the x-axis, a ruling-A plane
 * at (0, t) on the y-axis, t = its circle's affine coordinate p/q. Points at
 * infinity (|q| ≈ 0) are skipped, as in any affine patch.
 */
export function makeIso2AxesEmbedding(eps: number = EPS_PLANE_CHART): SceneEmbedding {
  return {
    stateDim: rulingStateDim(),
    label: 'iso2-axes',
    pretty: 'one plane orbit on the two coordinate axes of Iso₂',
    embed(buf, off, out, outOff): boolean {
      const { family, p, q } = classifyRulingPlane(buf, off);
      if (Math.abs(q) <= eps * Math.hypot(p, q)) return false;
      const t = p / q;
      out[outOff]     = family === 'B' ? t : 0;
      out[outOff + 1] = family === 'B' ? 0 : t;
      out[outOff + 2] = 0;
      return true;
    },
  };
}

export function makeRulingCircleEmbeddings(
  radius = 1, gap = 0.3,
): [SceneEmbedding, SceneEmbedding] {
  const cx = radius + gap / 2;
  const make = (coord: 0 | 1, center: number): SceneEmbedding => ({
    stateDim: stateDim(),
    label: `iso-circle-${coord === 0 ? 'v3' : 'v2'}`,
    pretty: coord === 0 ? 'the v₃ ruling circle' : 'the v₂ ruling circle',
    embed(buf, off, out, outOff): boolean {
      const v1 = buf[off], v2 = buf[off + 1], v3 = buf[off + 2], v4 = buf[off + 3];
      let p = coord === 0 ? v3 : v2;
      let q = v4;
      if (p * p + q * q < 1e-20) {
        p = v1;
        q = coord === 0 ? v2 : v3;
      }
      const th = 2 * Math.atan2(p, q);
      out[outOff]     = center + radius * Math.cos(th);
      out[outOff + 1] = radius * Math.sin(th);
      out[outOff + 2] = 0;
      return true;
    },
  });
  return [make(0, -cx), make(1, cx)];
}
