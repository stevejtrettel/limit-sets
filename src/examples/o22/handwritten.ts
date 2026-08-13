/**
 * ═══ HAND-WRITTEN INPUT — the O(2,2) family's mathematical data ═══
 * (from Max's `O22 stuff for steve.nb`, repo root)
 *
 * Setting: R⁴ with a signature-(2,2) form Q. Unlike the O(4,2) family, the
 * flag manifold here is the space of isotropic LINES — the null quadric
 * {Q(v,v) = 0} ⊂ RP³ — so k = 1: states are vectors, and the "plane"
 * machinery degenerates gracefully to lines. The quadric is doubly ruled,
 * ≅ RP¹ × RP¹ (the full flag variety of O(2,2)), and the two chart
 * coordinates below are precisely the two ruling parameters: through the
 * point with coordinates (v₃, v₂) pass the Lagrangian planes with ruling
 * coordinates v₃ (the span(e₂,e₄)-family) and v₂ (the span(e₃,e₄)-family).
 * A limit set is a curve in this square.
 */

import { type Mat, mat, matTranspose } from '../../core/matrix.ts';
import type { EntryChartSpec } from '../../core/entryChart.ts';

/** The invariant form: anti-diagonal hyperbolic pairs (e₁,e₄) ↦ −1,
 *  (e₂,e₃) ↦ +1. Signature (2,2), Q² = I (so Q⁻¹ = Q and g ↦ gᵀ is an
 *  automorphism of O(Q)). */
export function formO22(): Mat {
  return mat([
    [ 0, 0, 0, -1],
    [ 0, 0, 1,  0],
    [ 0, 1, 0,  0],
    [-1, 0, 0,  0],
  ]);
}

/**
 * The chart of the null quadric Iso₁(R^{2,2}) ⊂ RP³: normalize v₄ = 1
 * (denom row 4, basepoint line span(e₄)); then Q(v, v) = 0 reads
 * −2v₁ + 2v₂v₃ = 0, so v₁ = v₂v₃ is dependent and (v₃, v₂) are the chart —
 * the notebook's `affinechartasamap` = {mat[[3,4]], mat[[2,4]]}, in that
 * order.
 */
export function isoChartSpec(): EntryChartSpec {
  return {
    n: 4,
    k: 1,
    denomRows: [3],                    // row 4 (1-based): v₄ = 1
    entries: [[2, 0], [1, 0]],         // (v₃, v₂), 0-based (row, col)
    labels: ['v₃', 'v₂'],
    tag: 'iso',
  };
}

/** Both chart coordinates — the picture is the (v₃, v₂) square itself. */
export function defaultAxes(): readonly number[] {
  return [0, 1];
}

/** Parameters of the chart-sweeping unipotent: n12 moves the v₃ ruling
 *  coordinate, n13 the v₂ one. */
export interface UnipotentParams { n12: number; n13: number; }

/** N(n₁₂, n₁₃) = exp of the full nilradical element — the notebook's
 *  NN = MatrixExp[nn], with nn forced by nnᵀQ + Q·nn = 0. */
export function unipotentGen({ n12, n13 }: UnipotentParams): Mat {
  return mat([
    [1, n12, n13, n12 * n13],
    [0, 1,   0,   n13],
    [0, 0,   1,   n12],
    [0, 0,   0,   1],
  ]);
}

/** Chart of N(n₁₂, n₁₃)·span(e₄): (v₃, v₂) = (n₁₂, n₁₃) — the notebook's
 *  Out `affinechartasamap[NN] = {n[1,2], n[1,3]}`; the gates' independent
 *  reference. */
export function expectedChartOfUnipotent(
  { n12, n13 }: UnipotentParams,
): readonly number[] {
  return [n12, n13];
}

/** Round-trip gate cases: the notebook's demo values and an irrational pair. */
export function chartTestCases(): readonly UnipotentParams[] {
  return [
    { n12: 1, n13: 1 },
    { n12: Math.SQRT2, n13: Math.PI / 7 },
  ];
}

/** On the v₄-normalized vector M (length 4, M[3] = 1), the one dependent
 *  entry is v₁ = v₂v₃: residual M[0] − M[1]·M[2]. Zero iff the listed
 *  entries determine the point — chart completeness. */
export function dependentEntryResiduals(M: Float64Array): readonly number[] {
  return [M[0] - M[1] * M[2]];
}

/** The notebook's demo group: a = N(1, 1), b = aᵀ. */
export function demoGenerators(): readonly Mat[] {
  const a = unipotentGen({ n12: 1, n13: 1 });
  return [a, matTranspose(a)];
}

/**
 * The SL₂×SL₂ construction: identify v ∈ R⁴ with M = [[v₁,v₂],[v₃,v₄]], so
 * Q(v,v) = −2·det M, and a pair (A, B) of 2×2 matrices acts by M ↦ A·M·Bᵀ —
 * preserving Q exactly when det A · det B = 1 (checked). This is the double
 * cover SL(2,R)×SL(2,R) → SO⁺(2,2): factor A drives the v₂ ruling circle,
 * factor B the v₃ one. `factorPair` returns the 4×4 image, enabling catalog
 * groups built factor-by-factor: (Γ, id) freezes one coordinate, the
 * diagonal (γ, γ) draws y = x, and independent Fuchsian pairs (ρ_L, ρ_R)
 * draw the graph of their boundary correspondence.
 */
export function factorPair(A: readonly number[][], B: readonly number[][]): Mat {
  const [[a, b], [c, d]] = A;
  const [[p, q], [r, s]] = B;
  const det = (a * d - b * c) * (p * s - q * r);
  if (Math.abs(det - 1) > 1e-12) {
    throw new Error(`factorPair: det A · det B = ${det}, need 1 to preserve Q`);
  }
  return mat([
    [p * a, q * a, p * b, q * b],
    [r * a, s * a, r * b, s * b],
    [p * c, q * c, p * d, q * d],
    [r * c, s * c, r * d, s * d],
  ]);
}

/** The standard SL(2,ℤ) generators, for building factor pairs. */
export const SL2_U: readonly number[][] = [[1, 1], [0, 1]];
export const SL2_L: readonly number[][] = [[1, 0], [1, 1]];
export const SL2_ID: readonly number[][] = [[1, 0], [0, 1]];

// ─── Iso₂: the partial flag variety of isotropic 2-PLANES ───────────────────
//
// Iso₂(R^{2,2}) is DISCONNECTED: two circles, the two rulings of the quadric.
// In the M = [[v₁, v₂], [v₃, v₄]] picture (Q = −2·det), an isotropic plane is
// the set of rank-≤1 matrices with a fixed COLUMN space [x] (ruling A, moved
// by the first SL₂ factor, x ↦ Ax) or a fixed ROW space [y] (ruling B, moved
// by the second, y ↦ By). The pipeline treats Iso₂ as ONE space: seed a
// single plane generically (gap-after-λ₂ word powered up on a generic
// 2-plane — the seed lands in whichever circle the dynamics picks), orbit
// that single seed, and CLASSIFY each orbit point into its component at
// picture time (see `classifyRulingPlane`). Ruling-preserving groups light up
// one circle; groups containing a swap (see `rulingSwap`) light up both.

export type Ruling = 'A' | 'B';

/**
 * Which circle a plane lies in, and where on it — from the Plücker
 * coordinates p_ij = uᵢvⱼ − uⱼvᵢ of the frame (u, v). Hand-derived patterns:
 *   ruling A (span{(s,0,t,0), (0,s,0,t)}):  p₁₃ = p₂₄ = 0,  p₂₃ = −p₁₄,
 *     and (p₁₂, p₁₄, p₃₄) ∝ (s², st, t²) — the Veronese of the circle
 *     coordinate [s : t] (affine value s/t = the v₂ ruling parameter);
 *   ruling B (span{(s,t,0,0), (0,0,s,t)}):  p₁₂ = p₃₄ = 0,  p₂₃ = +p₁₄,
 *     with (p₁₃, p₁₄, p₂₄) ∝ the Veronese of [s : t] (affine s/t = v₃).
 * Exactly one pattern holds on an isotropic plane; on a unit frame the six
 * p_ij have norm 1, so comparing the two vanishing-pair masses is a
 * well-scaled classifier. Returns the component, a projective pair (p, q) ∝
 * (s, t) (read from the heavier half of the Veronese triple; the overall
 * sign is meaningless, as befits RP¹), and the residual of the claimed
 * pattern (≈0 iff the plane really lies on Iso₂ in that component).
 */
export function classifyRulingPlane(
  buf: Float64Array, off = 0,
): { family: Ruling; p: number; q: number; residual: number } {
  const u = (r: number): number => buf[off + r];
  const v = (r: number): number => buf[off + 4 + r];
  const pl = (i: number, j: number): number => u(i) * v(j) - u(j) * v(i);
  const p12 = pl(0, 1), p13 = pl(0, 2), p14 = pl(0, 3);
  const p23 = pl(1, 2), p24 = pl(1, 3), p34 = pl(2, 3);
  const massA = p13 * p13 + p24 * p24;    // vanishes on ruling A
  const massB = p12 * p12 + p34 * p34;    // vanishes on ruling B
  if (massA <= massB) {
    const residual = Math.sqrt(massA + (p23 + p14) * (p23 + p14));
    return Math.abs(p12) >= Math.abs(p34)
      ? { family: 'A', p: p12, q: p14, residual }    // s·(s, t)
      : { family: 'A', p: p14, q: p34, residual };   // t·(s, t)
  }
  const residual = Math.sqrt(massB + (p23 - p14) * (p23 - p14));
  return Math.abs(p13) >= Math.abs(p24)
    ? { family: 'B', p: p13, q: p14, residual }
    : { family: 'B', p: p14, q: p24, residual };
}

/** The ruling swap S: e₂ ↔ e₃ (M ↦ Mᵀ in the matrix picture). S ∈ O(Q) with
 *  det S = −1, S² = I; conjugation by S exchanges the two SL₂ factors, so S
 *  maps each ruling circle onto the other. Groups containing S draw their
 *  plane orbit in BOTH circles. */
export function rulingSwap(): Mat {
  return mat([
    [1, 0, 0, 0],
    [0, 0, 1, 0],
    [0, 1, 0, 0],
    [0, 0, 0, 1],
  ]);
}

/**
 * The chart of one ruling circle ⊂ Gr(2, 4): the affine cell of that
 * ruling's basepoint, coordinatized by its single free entry.
 *   A: basepoint span(e₃, e₄) (x = (0, 1)), cell at rows 3, 4; the
 *      normalized M has columns (t, 0, 1, 0), (0, t, 0, 1), and t is the
 *      v₂ ruling coordinate (the plane of x = (t, 1)).
 *   B: basepoint span(e₂, e₄) (y = (0, 1)), cell at rows 2, 4; columns
 *      (t, 1, 0, 0), (0, 0, t, 1), and t is the v₃ ruling coordinate.
 * Each chart covers its circle minus one plane (A: span(e₁, e₂),
 * B: span(e₁, e₃)) — the point at infinity, chart-singular as always.
 */
export function rulingChartSpec(family: Ruling): EntryChartSpec {
  return family === 'A'
    ? { n: 4, k: 2, denomRows: [2, 3], entries: [[0, 0]], labels: ['v₂'], tag: 'rulA' }
    : { n: 4, k: 2, denomRows: [1, 3], entries: [[0, 0]], labels: ['v₃'], tag: 'rulB' };
}

/** Spanning vectors of the ruling's basepoint plane (chart value 0). */
export function rulingBasepoint(family: Ruling): readonly (readonly number[])[] {
  return family === 'A'
    ? [[0, 0, 1, 0], [0, 0, 0, 1]]    // span(e₃, e₄)
    : [[0, 1, 0, 0], [0, 0, 0, 1]];   // span(e₂, e₄)
}

/** Ruling chart of N(n₁₂, n₁₃)·basepoint, in closed form: the unipotent
 *  moves ruling B by n₁₂ and ruling A by n₁₃ — the two halves of
 *  `expectedChartOfUnipotent`, one per circle. The gates' independent
 *  reference for the plane pipelines. */
export function expectedRulingChartOfUnipotent(
  { n12, n13 }: UnipotentParams, family: Ruling,
): number {
  return family === 'A' ? n13 : n12;
}

/** On the chart-normalized column-stacked 4×2 state M, the three dependent
 *  entries forced by "isotropic AND in this ruling" — all zero iff the one
 *  listed entry determines the plane (each circle is 1-dimensional). */
export function rulingDependentResiduals(
  M: Float64Array, family: Ruling,
): readonly number[] {
  return family === 'A'
    ? [M[1], M[4], M[5] - M[0]]     // col-0 row 2, col-1 row 1, t on both diagonals
    : [M[2], M[4], M[6] - M[0]];    // col-0 row 3, col-1 row 1, t on both diagonals
}
