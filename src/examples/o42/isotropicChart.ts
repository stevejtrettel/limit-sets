/**
 * The isotropic chart of Iso₂(R^{4,2}) as SceneEmbeddings — a thin binding of
 * the generic entry-chart machine (core/entryChart) to this family's
 * hand-written spec (./handwritten.ts).
 *
 * The construction (all computed generically, per point, at picture time —
 * the walk stays on Stiefel frames, see core/grassmannian):
 *   1. affine chart M = X·B⁻¹ with the identity in rows 5, 6 (the cell of the
 *      basepoint plane span(e₅, e₆)); non-transverse planes are skipped;
 *   2. read the five independent entries (M₃₁, M₃₂, M₄₁, M₄₂, M₁₁) — on the
 *      isotropic locus MᵀQM = 0 solves for the other three as quadratics
 *      (M₂₁ = −½(M₃₁²+M₄₁²), M₁₂ = ½(M₃₂²+M₄₂²), M₂₂ = M₁₁ − M₃₁M₃₂ − M₄₁M₄₂,
 *      verified on orbit planes by the gates), so the five are a chart → R⁵;
 *   3. project R⁵ → R³ by an axis triple (default Max's (M₃₁, M₄₁, M₁₁)) or a
 *      PCA fit of the orbit's chart cloud.
 */

import type { SceneEmbedding } from '../../core/scene.ts';
import type { Orbit } from '../../core/orbit.ts';
import { makeEntryChart } from '../../core/entryChart.ts';
import { makeIsotropyResidual, EPS_PLANE_CHART } from '../../core/grassmannian.ts';
import { Q_O42, ISO_CHART_SPEC, DEFAULT_AXES } from './handwritten.ts';

export { DEFAULT_AXES };

const chart = makeEntryChart(ISO_CHART_SPEC);

export const STATE_DIM = chart.stateDim;
export const CHART_DENOM_ROWS = ISO_CHART_SPEC.denomRows;
export const ISO_COORD_LABELS = ISO_CHART_SPEC.labels;

/** The chart map Iso₂ → R⁵ as a reusable per-point function; false =
 *  chart-singular, skip. */
export const makeIsotropicCoords = (eps: number = EPS_PLANE_CHART) =>
  chart.makeCoords(eps);

/** max |XᵀQX| of the state — 0 iff the plane is isotropic. */
export const isotropyResidual = makeIsotropyResidual(Q_O42, ISO_CHART_SPEC.k);

/** Axis-triple view of the chart: pick 3 of the 5 coordinates. */
export const makeIsotropicAxisEmbedding = (
  axes: readonly number[] = DEFAULT_AXES, eps: number = EPS_PLANE_CHART,
): SceneEmbedding => chart.axisEmbedding(axes, eps);

/** PCA view of the orbit's chart cloud (null if no point lies in the chart). */
export const fitIsotropicPCAEmbedding = (
  orbit: Orbit, eps: number = EPS_PLANE_CHART,
): SceneEmbedding | null => chart.fitPCAEmbedding(orbit, eps);
