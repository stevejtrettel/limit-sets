/**
 * ═══ Iso₂(R^{2,2}) as TWO CIRCLES — the fresh, direct coordinatization ═══
 *
 * Fold v = (v₁,v₂,v₃,v₄) into M = [[v₁,v₂],[v₃,v₄]] — a pure re-indexing,
 * chosen so Max's form (handwritten.ts `formO22`) reads Q(v,v) = −2·det M.
 * Then the null cone is the rank-≤1 matrices, the quadric is the Segre
 * surface RP¹×RP¹, and a totally isotropic 2-plane is a 2-dimensional space
 * of rank-≤1 matrices — which forces a common column space OR a common row
 * space. That dichotomy is the double ruling:
 *
 *   family A, [x] ∈ RP¹:  P_A([x]) = {x·wᵀ} = span{(x₁,0,x₂,0),(0,x₁,0,x₂)}
 *   family B, [y] ∈ RP¹:  P_B([y]) = {w·yᵀ} = span{(y₁,y₂,0,0),(0,0,y₁,y₂)}
 *
 * So Iso₂ = RP¹_A ⊔ RP¹_B with honest homogeneous coordinates (the affine
 * values x₁/x₂ and y₁/y₂ are the notebook's v₂ and v₃ ruling parameters).
 *
 * Every g ∈ O(Q) is, in the matrix model, either
 *   ruling-preserving  M ↦ A·M·Bᵀ   — as a 4×4 matrix exactly A⊗B, or
 *   ruling-swapping    M ↦ A·Mᵀ·Bᵀ  — i.e. (A⊗B)·S, S = the v₂↔v₃ swap,
 * with det A·det B = 1 and (A,B) unique up to (λA, λ⁻¹B). The Kronecker
 * block pattern G_ij = a_ij·B lets us RECOVER (A,B) from any given 4×4
 * generator, once, at build time (`factorRulingElement`), certified by a
 * reconstruction residual. The induced action on the two circles is pure
 * Möbius:
 *
 *   preserving:  [x] ↦ [Ax] on A,          [y] ↦ [By] on B
 *   swapping:    [x] ↦ [Bx] landing on B,  [y] ↦ [Ay] landing on A
 *
 * (swap check: g(x·wᵀ) = A·(x·wᵀ)ᵀ·Bᵀ = (Aw)(Bx)ᵀ, common ROW space [Bx].)
 *
 * The orbit state is therefore (c₁, c₂, tag) — a point of one circle plus
 * which circle — and one generator application is a single 2×2 product plus
 * possibly a tag flip. The state cannot drift off Iso₂, because these
 * coordinates ARE Iso₂. Seeding is the closed-form fixed point of a word's
 * 2×2 factor on each circle (equivalently: span(v₁,v₂) and span(v₁,v₃) of
 * the word's 4×4 eigenvectors — the two ruling planes through ξ₊ on the
 * quadric); per-factor hyperbolicity tr² > 4·det is the whole certificate,
 * so the diagonal groups' permanently tied middle spectrum (|λ₂| = |λ₃| on
 * R⁴) never enters.
 */

import { type Mat, mat, matMul, matInverse } from '../../core/matrix.ts';
import type { GroupAction } from '../../core/group.ts';
import type { SceneEmbedding } from '../../core/scene.ts';
import { rulingSwap, type Ruling } from './handwritten.ts';

// ─── The plane a circle point names, back in R⁴ ─────────────────────────────

/** Spanning vectors (in v-coordinates) of the isotropic plane named by a
 *  circle point — the bridge from circle coordinates to the ambient linear
 *  action; the gates push these through the raw 4×4 matrices. */
export function planeFrame(
  family: Ruling, c1: number, c2: number,
): readonly (readonly number[])[] {
  return family === 'A'
    ? [[c1, 0, c2, 0], [0, c1, 0, c2]]    // {x·wᵀ}, x = (c₁, c₂)
    : [[c1, c2, 0, 0], [0, 0, c1, c2]];   // {w·yᵀ}, y = (c₁, c₂)
}

// ─── Factoring a 4×4 element of O(Q) into its 2×2 pair ──────────────────────

/** g ∈ O(Q) un-folded: g(M) = A·M·Bᵀ (swap=false) or A·Mᵀ·Bᵀ (swap=true),
 *  det A = det B = ±1, `residual` the relative reconstruction error of the
 *  certified branch (≈0 or the factorization would have thrown). */
export interface RulingFactor {
  swap: boolean;
  A: Mat;
  B: Mat;
  residual: number;
}

/** Kronecker product A⊗B of two 2×2s — 4×4 blocks a_ij·B (the same pattern
 *  handwritten.ts's `factorPair` writes out by hand). */
export function kron2(A: Mat, B: Mat): Mat {
  const K = new Float64Array(16);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const a = A[i * 2 + j];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      K[(2 * i + r) * 4 + (2 * j + c)] = a * B[r * 2 + c];
    }
  }
  return K;
}

const FACTOR_TOL = 1e-9;

/** Nearest Kronecker factorization K ≈ A⊗B by the block pattern: B = the
 *  largest 2×2 block, a_ij = ⟨G_ij, B⟩/⟨B, B⟩; exact iff residual ≈ 0. */
function tryKron(K: Mat): { A: Mat; B: Mat; residual: number } {
  const block = (i: number, j: number): Float64Array => Float64Array.of(
    K[(2 * i) * 4 + 2 * j],     K[(2 * i) * 4 + 2 * j + 1],
    K[(2 * i + 1) * 4 + 2 * j], K[(2 * i + 1) * 4 + 2 * j + 1],
  );
  const dot = (P: Float64Array, R: Float64Array): number =>
    P[0] * R[0] + P[1] * R[1] + P[2] * R[2] + P[3] * R[3];

  let B = block(0, 0), bNorm = dot(B, B);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const G = block(i, j), n = dot(G, G);
    if (n > bNorm) { B = G; bNorm = n; }
  }
  const A = new Float64Array(4);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    A[i * 2 + j] = dot(block(i, j), B) / bNorm;
  }
  const rec = kron2(A, B);
  let err = 0, mag = 0;
  for (let k = 0; k < 16; k++) {
    const d = K[k] - rec[k];
    err += d * d;
    mag += K[k] * K[k];
  }
  return { A, B, residual: Math.sqrt(err / mag) };
}

const det2 = (M: Mat): number => M[0] * M[3] - M[1] * M[2];

/**
 * Un-fold a 4×4 element of O(Q) into its certified (swap?, A, B). Tries
 * g = A⊗B first; failing that, g·S (S² = I) — success there proves
 * g(M) = A·Mᵀ·Bᵀ. Scales so det A = det B = ±1 (any true factorization of a
 * Q-preserving g has det A·det B = +1, since det A·det B = −1 would send
 * Q ↦ −Q). Throws if neither branch factors: g does not preserve Q.
 */
export function factorRulingElement(g: Mat): RulingFactor {
  if (g.length !== 16) throw new Error('factorRulingElement: expected a 4×4 matrix');
  const direct = tryKron(g);
  const viaSwap = tryKron(matMul(g, rulingSwap()));
  const swap = direct.residual > FACTOR_TOL;
  const best = swap ? viaSwap : direct;
  if (best.residual > FACTOR_TOL) {
    throw new Error(
      `factorRulingElement: not in O(Q) — Kronecker residuals ` +
      `${direct.residual.toExponential(2)} (direct), ${viaSwap.residual.toExponential(2)} (swapped)`,
    );
  }
  const dA = det2(best.A);
  if (Math.abs(dA) < 1e-14) throw new Error('factorRulingElement: singular factor');
  const s = Math.sqrt(Math.abs(dA));
  const A = Float64Array.from(best.A, (v) => v / s);
  const B = Float64Array.from(best.B, (v) => v * s);
  return { swap, A, B, residual: best.residual };
}

// ─── The circle-state GroupAction ───────────────────────────────────────────

/** State layout: (c₁, c₂, tag) — a point [c₁:c₂] of one ruling circle, tag
 *  +1 = family A (common column space), −1 = family B (common row space). */
export const TAG_A = 1;
export const TAG_B = -1;

export const familyOfTag = (tag: number): Ruling => (tag > 0 ? 'A' : 'B');

export interface RulingCircleAction extends GroupAction {
  /** Certified factor of each alphabet code (inverses factored independently
   *  from `matInverse` — self-verifying). */
  readonly factors: readonly RulingFactor[];
  /** Display labels in code order (a, a⁻¹, b, … — involutions one code). */
  readonly labels: readonly string[];
}

/**
 * The action of the group on Iso₂ = RP¹ ⊔ RP¹, with each alphabet matrix
 * factored ONCE here: one orbit step is a single 2×2 product plus possibly a
 * tag flip. Alphabet ordering mirrors the recipe's (`generatingSet`): a free
 * generator contributes [g, g⁻¹] as consecutive codes, an involution one
 * self-inverse code — so catalog `rulingFallbackWord`s keep their meaning.
 * `customLabels` (per CODE, e.g. the hypergeometric walk's T, B, B⁻¹)
 * replaces the default a, a⁻¹, b, … lettering.
 */
export function makeRulingCircleAction(
  generators: readonly Mat[],
  involutions?: readonly boolean[],
  customLabels?: readonly string[],
): RulingCircleAction {
  const factors: RulingFactor[] = [];
  const inverse: number[] = [];
  const labels: string[] = [];
  const names = 'abcdefgh';
  generators.forEach((M, i) => {
    if (involutions?.[i]) {
      inverse.push(factors.length);
      factors.push(factorRulingElement(M));
      labels.push(names[i]);
    } else {
      const fwd = factors.length;
      inverse.push(fwd + 1, fwd);
      factors.push(factorRulingElement(M));
      factors.push(factorRulingElement(matInverse(M)));
      labels.push(names[i], `${names[i]}⁻¹`);
    }
  });
  if (customLabels) {
    if (customLabels.length !== factors.length) {
      throw new Error(
        `makeRulingCircleAction: ${customLabels.length} labels for ${factors.length} generator codes`,
      );
    }
    labels.splice(0, labels.length, ...customLabels);
  }

  return {
    numGenerators: factors.length,
    stateDim: 3,
    inverse: Uint8Array.from(inverse),
    factors,
    labels,
    apply(g, src, sOff, dst, dOff): void {
      const c1 = src[sOff], c2 = src[sOff + 1], tag = src[sOff + 2];
      const f = factors[g];
      // Which 2×2 moves this point: preserving uses the point's own factor
      // (A on circle A, B on circle B); swapping uses the OTHER factor and
      // flips the circle.
      const onA = tag > 0;
      const M = f.swap ? (onA ? f.B : f.A) : (onA ? f.A : f.B);
      dst[dOff]     = M[0] * c1 + M[1] * c2;
      dst[dOff + 1] = M[2] * c1 + M[3] * c2;
      dst[dOff + 2] = f.swap ? -tag : tag;
    },
    normalize(buf, off): void {
      const h = Math.hypot(buf[off], buf[off + 1]);
      if (h > 0) { buf[off] /= h; buf[off + 1] /= h; }
      buf[off + 2] = buf[off + 2] > 0 ? TAG_A : TAG_B;
    },
  };
}

// ─── Seeding: closed-form fixed points on each circle ───────────────────────

/**
 * The single 2×2 by which an apply-order word acts on the circle it STARTS
 * on. Tag bookkeeping folds swaps; if the word has an odd swap count it maps
 * the start circle to the other one, so the fold runs a second time (the
 * word squared) to get a genuine self-map — `doubled` records this.
 */
export function wordCircleSelfMap(
  factors: readonly RulingFactor[], word: readonly number[], start: Ruling,
): { M: Mat; doubled: boolean } {
  let onA = start === 'A';
  let M = mat([[1, 0], [0, 1]]);
  const fold = (): void => {
    for (const g of word) {
      const f = factors[g];
      const step = f.swap ? (onA ? f.B : f.A) : (onA ? f.A : f.B);
      M = matMul(step, M);
      if (f.swap) onA = !onA;
    }
  };
  fold();
  const doubled = (start === 'A') !== onA;
  if (doubled) fold();
  return { M, doubled };
}

/** A certified limit point on one circle: the attracting (or parabolic)
 *  fixed point of the word's 2×2 self-map of that circle. */
export interface CircleSeedPoint {
  family: Ruling;
  point: readonly [number, number];
  kind: 'hyperbolic' | 'parabolic';
  /** |λ₂/λ₁| of the self-map — contraction toward the point (1 = parabolic). */
  gap: number;
  word: readonly number[];
  /** The word acted as its square on this circle (odd swap count). */
  doubled: boolean;
}

/**
 * Fixed-point analysis of a Möbius map of RP¹ given by a 2×2 matrix (scale
 * irrelevant — normalized to unit Frobenius first). Returns null for maps
 * with no distinguished fixed point on the circle: elliptic (tr² < 4det),
 * ±scalar, and the trace-zero involution case |λ₁| = |λ₂|.
 */
export function mobiusFixedPoint(
  W: Mat,
): { point: [number, number]; kind: 'hyperbolic' | 'parabolic'; gap: number } | null {
  const n = Math.hypot(W[0], W[1], W[2], W[3]);
  if (n === 0) return null;
  const a = W[0] / n, b = W[1] / n, c = W[2] / n, d = W[3] / n;
  const tr = a + d, det = a * d - b * c;
  const disc = tr * tr - 4 * det;
  const scalar = Math.abs(b) + Math.abs(c) + Math.abs(a - d) < 1e-12;
  if (scalar || disc < -1e-12) return null;                 // ±λI or elliptic
  const parabolic = disc <= 1e-12;
  if (!parabolic && Math.abs(tr) < 1e-9) return null;       // λ₁ = −λ₂: no attractor
  const sq = parabolic ? 0 : Math.sqrt(disc);
  const lam = (tr + (tr >= 0 ? sq : -sq)) / 2;              // the LARGER |λ|
  const gap = parabolic ? 1 : Math.abs((tr - (tr >= 0 ? sq : -sq)) / 2 / lam);
  // Eigenvector of [[a,b],[c,d]] for λ: rows of (W − λI) give (b, λ−a) and
  // (λ−d, c); take the better-conditioned one.
  const v1: [number, number] = [b, lam - a];
  const v2: [number, number] = [lam - d, c];
  const pick = Math.hypot(...v1) >= Math.hypot(...v2) ? v1 : v2;
  const h = Math.hypot(...pick);
  if (h < 1e-14) return null;
  return { point: [pick[0] / h, pick[1] / h], kind: parabolic ? 'parabolic' : 'hyperbolic', gap };
}

/**
 * Seed the limit set with ONE point per circle — the attracting fixed point
 * of a word's 2×2 factor on that circle (equivalently, the planes
 * span(v₁,v₂) and span(v₁,v₃) of the word's 4×4 eigenvectors). `word` (e.g.
 * a catalog `rulingFallbackWord`) is tried first; each circle it fails on
 * falls back to a breadth-first scan of non-backtracking words (cheap — 2×2
 * products), preferring hyperbolic over parabolic. A circle with NO
 * non-elliptic word ≤ maxLen genuinely has no limit points from this scan
 * (e.g. an identity factor: SL₂×id's B-circle) and is left unseeded.
 */
export function seedRulingCircles(
  action: RulingCircleAction,
  opts: { word?: readonly number[]; maxLen?: number } = {},
): { basepoints: Float64Array[]; seeds: CircleSeedPoint[]; note: string } {
  const { factors, inverse, labels, numGenerators } = action;
  const maxLen = opts.maxLen ?? 8;

  const analyze = (word: readonly number[], family: Ruling): CircleSeedPoint | null => {
    const { M, doubled } = wordCircleSelfMap(factors, word, family);
    const fp = mobiusFixedPoint(M);
    return fp && { family, point: fp.point, kind: fp.kind, gap: fp.gap, word, doubled };
  };

  const findFor = (family: Ruling): CircleSeedPoint | null => {
    let parabolic: CircleSeedPoint | null = null;
    const consider = (word: readonly number[]): CircleSeedPoint | null => {
      const s = analyze(word, family);
      if (s?.kind === 'hyperbolic') return s;
      if (s && !parabolic) parabolic = s;
      return null;
    };
    if (opts.word) {
      const s = consider(opts.word);
      if (s) return s;
    }
    let layer: number[][] = [[]];
    for (let len = 1; len <= maxLen; len++) {
      const next: number[][] = [];
      for (const w of layer) {
        const last = w[w.length - 1];
        for (let g = 0; g < numGenerators; g++) {
          if (w.length > 0 && g === inverse[last]) continue;
          const word = [...w, g];
          const s = consider(word);
          if (s) return s;
          next.push(word);
        }
      }
      layer = next;
    }
    return parabolic;
  };

  const seeds = (['A', 'B'] as const)
    .map(findFor)
    .filter((s): s is CircleSeedPoint => s !== null);

  const basepoints = seeds.map((s) =>
    Float64Array.of(s.point[0], s.point[1], s.family === 'A' ? TAG_A : TAG_B));

  // Words are apply-order, so the group element is the reversed product.
  const show = (w: readonly number[]): string =>
    [...w].reverse().map((g) => labels[g]).join('·');
  const note = seeds.length === 0
    ? 'no non-elliptic words — both circles empty'
    : seeds
        .map((s) =>
          `circle ${s.family}: ξ₊(${show(s.word)}${s.doubled ? ' squared' : ''}) ` +
          `${s.kind}${s.kind === 'hyperbolic' ? ` gap ${s.gap.toFixed(3)}` : ''}`)
        .join(';  ') +
      (seeds.length === 1 ? ';  other circle: no non-elliptic word — left empty' : '');

  return { basepoints, seeds, note };
}

// ─── Drawing: the two circles into the plane ────────────────────────────────

/**
 * Primary picture: each RP¹ as a round circle via trig-free angle doubling,
 *   [c₁:c₂] ↦ center + r·((c₁²−c₂²), 2c₁c₂)/(c₁²+c₂²),
 * injective on RP¹ with no chart singularity. Family A on the left, B on
 * the right, z = 0.
 */
export function rulingCirclesEmbedding(
  opts: { separation?: number; radius?: number } = {},
): SceneEmbedding {
  // Default keeps radius-1.5 tick marks of the two circles disjoint.
  const sep = opts.separation ?? 1.75;
  const r = opts.radius ?? 1;
  return {
    stateDim: 3,
    label: 'circles',
    pretty: 'Iso₂ = two ruling circles (angle-doubled RP¹s; A left, B right)',
    embed(buf, off, out, outOff): boolean {
      const c1 = buf[off], c2 = buf[off + 1];
      const n2 = c1 * c1 + c2 * c2;
      if (!(n2 > 0)) return false;
      out[outOff]     = (buf[off + 2] > 0 ? -sep : sep) + r * (c1 * c1 - c2 * c2) / n2;
      out[outOff + 1] = r * 2 * c1 * c2 / n2;
      out[outOff + 2] = 0;
      return true;
    },
  };
}

/**
 * Secondary picture, for reading numbers against Max's notebook: the affine
 * ruling parameters on two horizontal lines — circle A's v₂ = c₁/c₂ at
 * y = +lineOffset (default 1), circle B's v₃ at y = −lineOffset.
 * Chart-singular at [1:0] (skipped). `lineOffset` plays the same role as the
 * circle embedding's `radius`: tick marks are drawn between two offsets.
 */
export function rulingAffineEmbedding(
  opts: { lineOffset?: number } = {},
): SceneEmbedding {
  const yOff = opts.lineOffset ?? 1;
  return {
    stateDim: 3,
    label: 'affine',
    pretty: 'ruling parameters v₂ (A, y=+1) and v₃ (B, y=−1) on affine lines',
    embed(buf, off, out, outOff): boolean {
      const c1 = buf[off], c2 = buf[off + 1];
      if (Math.abs(c2) < 1e-12 * Math.abs(c1)) return false;
      out[outOff]     = c1 / c2;
      out[outOff + 1] = buf[off + 2] > 0 ? yOff : -yOff;
      out[outOff + 2] = 0;
      return true;
    },
  };
}
