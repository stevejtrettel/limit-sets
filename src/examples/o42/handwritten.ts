/**
 * ═══ HAND-WRITTEN INPUT — the O(4,2) family's mathematical data ═══
 *
 * Everything in this file is authored by hand (worked out on paper / in
 * Mathematica), not computed by the engine; everything else in the family is
 * a function of these inputs. This is the complete list of what a
 * Grassmannian-type flag family supplies: the invariant form, the chart spec
 * (affine cell + independent entries), closed forms used for testing, and
 * starting generators. A sibling family (O(2,2), Lagrangian Gr, …) gets its
 * own file of exactly this shape.
 */

import { type Mat, mat } from '../../core/matrix.ts';
import type { EntryChartSpec } from '../../core/entryChart.ts';

/** The invariant form: hyperbolic pairs (e₁, e₆) ↦ −1 and (e₂, e₅) ↦ +1,
 *  identity on (e₃, e₄). Signature (4, 2), Q² = I. */
export const Q_O42: Mat = mat([
  [ 0, 0, 0, 0, 0, -1],
  [ 0, 0, 0, 0, 1,  0],
  [ 0, 0, 1, 0, 0,  0],
  [ 0, 0, 0, 1, 0,  0],
  [ 0, 1, 0, 0, 0,  0],
  [-1, 0, 0, 0, 0,  0],
]);

/**
 * The chart of Iso₂(R^{4,2}) ⊂ Gr(2, 6): affine cell of the basepoint plane
 * span(e₅, e₆) (identity block in rows 5, 6), coordinatized by the five
 * independent entries (M₃₁, M₃₂, M₄₁, M₄₂, M₁₁). On the isotropic locus
 * MᵀQM = 0 the remaining entries are quadratics in these:
 *   M₂₁ = −½(M₃₁² + M₄₁²),  M₁₂ = ½(M₃₂² + M₄₂²),
 *   M₂₂ = M₁₁ − M₃₁M₃₂ − M₄₁M₄₂.
 */
export const ISO_CHART_SPEC: EntryChartSpec = {
  n: 6,
  k: 2,
  denomRows: [4, 5],                                     // rows 5, 6 (1-based)
  entries: [[2, 0], [2, 1], [3, 0], [3, 1], [0, 0]],     // 0-based (row, col)
  labels: ['M₃₁', 'M₃₂', 'M₄₁', 'M₄₂', 'M₁₁'],
  tag: 'iso',
};

/** Default R⁵ → R³ projection: chart coordinates (M₃₁, M₄₁, M₁₁). */
export const DEFAULT_AXES: readonly [number, number, number] = [0, 2, 4];

export interface UnipotentParams {
  n13: number; n14: number; n23: number; n24: number; n15: number;
}

/** The general unipotent N(n₁₃, n₁₄, n₂₃, n₂₄, n₁₅) ∈ O(Q) fixing the flag of
 *  span(e₅, e₆): five free parameters (= dim Iso₂), the rest forced by
 *  gᵀQg = Q. */
export function unipotentGen({ n13, n14, n23, n24, n15 }: UnipotentParams): Mat {
  const half = (x: number): number => 0.5 * x;
  return mat([
    [1, 0, n13, n14, n15 - half(n13 * n23 + n14 * n24), half(n13 * n13 + n14 * n14)],
    [0, 1, n23, n24, -half(n23 * n23 + n24 * n24),      n15 + half(n13 * n23 + n14 * n24)],
    [0, 0, 1,   0,   -n23,                              n13],
    [0, 0, 0,   1,   -n24,                              n14],
    [0, 0, 0,   0,   1,                                 0],
    [0, 0, 0,   0,   0,                                 1],
  ]);
}

/** Chart coordinates of the plane N(params)·span(e₅, e₆), in closed form.
 *  Used only by the gates, as an independent reference for the chart
 *  pipeline. */
export function expectedChartOfUnipotent(
  { n13, n14, n23, n24, n15 }: UnipotentParams,
): [number, number, number, number, number] {
  return [-n23, n13, -n24, n14, n15 - 0.5 * (n13 * n23 + n14 * n24)];
}

/** Parameters of the notebook's demo group: a = N(1, 3, 1, 2, 0), paired with
 *  b = aᵀ — the gates' fixed engine-reference group. */
export const DEMO_PARAMS: UnipotentParams = { n13: 1, n14: 3, n23: 1, n24: 2, n15: 0 };
