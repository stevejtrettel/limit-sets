/**
 * Adaptive sampling of a (p,q,r) complex hyperbolic triangle group's limit set.
 *
 * The group is the Coxeter group ⟨s₁,s₂,s₃ | sᵢ², (sᵢsⱼ)^{n_ij}⟩, so plain
 * reduced-letter words revisit the same element many times (ijij = jiji in a
 * (4,4,4) group). Elements are enumerated exactly once instead, through the
 * R-Fuchsian representation at φ = π, where the group is an honest reflection
 * group of the real hyperbolic plane tiled by copies of a triangle T:
 *
 *   • sₖ is a right descent of g  ⟺  the wall g·Hₖ separates g·T from T
 *                                 ⟺  ⟨g·cₖ, x₀⟩ > 0
 *     (cₖ the outward unit normals of T, x₀ its incentre, ⟨cₖ, x₀⟩ = −1);
 *   • the parent of g ≠ 1 is g·sₖ for its smallest descent k.
 *
 * That parent map is a spanning tree of the Cayley graph, and every node's
 * subtree lies beyond the walls separating its tile from T, so it is
 * geometrically local. Walk it depth-first, carrying the same word in the
 * deformed group, and stop once the image of a fundamental piece is smaller
 * than ε in the picture.
 *
 * The fundamental piece: the six endpoints of the three side lines of T. Hₖ is
 * the axis of the translation Pₖ = (sⱼsₖsⱼ)(sᵢsₖsᵢ) (two reflections in lines
 * perpendicular to Hₖ at its two vertices), so in the deformed group the six
 * points are the fixed points of the same three words — honest limit points,
 * the boundary-map images of the Fuchsian ones.
 */
import type { CMat } from '@/core/complexMatrix';

export type Embed = (v: Float64Array, off: number, out: Float32Array, o: number) => boolean;

export interface Curve { pos: Float32Array; angle: Float32Array; count: number }

const NP = 6;          // points per piece

/** dst(18) = P · Q for flat interleaved complex 3×3; rescaled (projective). */
function mul(P: Float64Array, po: number, Q: Float64Array, qo: number, dst: Float64Array, d: number): void {
  let mx = 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    let re = 0, im = 0;
    for (let k = 0; k < 3; k++) {
      const a = P[po + 2 * (3 * r + k)], b = P[po + 2 * (3 * r + k) + 1];
      const x = Q[qo + 2 * (3 * k + c)], y = Q[qo + 2 * (3 * k + c) + 1];
      re += a * x - b * y; im += a * y + b * x;
    }
    dst[d + 2 * (3 * r + c)] = re; dst[d + 2 * (3 * r + c) + 1] = im;
    mx = Math.max(mx, Math.abs(re), Math.abs(im));
  }
  if (mx > 1e6) for (let i = 0; i < 18; i++) dst[d + i] /= mx;
}

/** dst(6) = M · v. */
function apply(M: Float64Array, mo: number, v: Float64Array, vo: number, dst: Float64Array, d: number): void {
  for (let r = 0; r < 3; r++) {
    let re = 0, im = 0;
    for (let k = 0; k < 3; k++) {
      const a = M[mo + 2 * (3 * r + k)], b = M[mo + 2 * (3 * r + k) + 1];
      re += a * v[vo + 2 * k] - b * v[vo + 2 * k + 1]; im += a * v[vo + 2 * k + 1] + b * v[vo + 2 * k];
    }
    dst[d + 2 * r] = re; dst[d + 2 * r + 1] = im;
  }
}

const wordMat = (S: readonly CMat[], word: readonly number[]): Float64Array => {
  let M = Float64Array.from([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
  for (const k of word) { const N = new Float64Array(18); mul(M, 0, S[k], 0, N, 0); M = N; }
  return M;
};

/** Dominant eigenvector of a complex 3×3 by power iteration. */
function dominant(M: Float64Array, iters = 400): Float64Array {
  const v = Float64Array.from([0.31, 0.17, -0.52, 0.23, 0.71, -0.11]);
  const w = new Float64Array(6);
  for (let i = 0; i < iters; i++) {
    apply(M, 0, v, 0, w, 0);
    let n = 0;
    for (let j = 0; j < 6; j++) n += w[j] * w[j];
    n = Math.sqrt(n);
    for (let j = 0; j < 6; j++) v[j] = w[j] / n;
  }
  return v;
}

/** The six side-line endpoints of the fundamental triangle, for reflections S. */
export function sideEndpoints(S: readonly CMat[]): Float64Array {
  const out = new Float64Array(NP * 6);
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3;
    const P = [j, k, j, i, k, i];
    const Pinv = [...P].reverse();
    out.set(dominant(wordMat(S, P)), 12 * k);
    out.set(dominant(wordMat(S, Pinv)), 12 * k + 6);
  }
  return out;
}

export interface TriangleData {
  /** deformed reflections */
  refl: readonly CMat[];
  /** R-Fuchsian (φ = π) reflections — real matrices stored as complex */
  refl0: readonly CMat[];
  /** outward unit normals of T at φ = π (real, ⟨cₖ, x₀⟩ = −1) */
  normals0: readonly Float64Array[];
  /** incentre of T (real, timelike) */
  x0: Float64Array;
}

const realForm = (a: Float64Array, ao: number, b: Float64Array): number =>
  a[ao] * b[0] + a[ao + 2] * b[2] - a[ao + 4] * b[4];   // real parts; form diag(1,1,−1)

export function sampleCurve(
  T: TriangleData, embed: Embed, angleOf: (p: Float32Array) => number,
  eps: number, maxDepth = 400, maxPoints = 900_000,
): Curve {
  const pos = new Float32Array(maxPoints * 3);
  const angle = new Float32Array(maxPoints);
  let count = 0;
  const pts = sideEndpoints(T.refl), pts0 = sideEndpoints(T.refl0);
  // sₖ·cⱼ for the "is k the smallest descent of g·sₖ" test: ⟨g sₖ cⱼ, x₀⟩
  const skc: Float64Array[][] = [0, 1, 2].map((k) => [0, 1, 2].map((j) => {
    const o = new Float64Array(6); apply(T.refl0[k], 0, T.normals0[j], 0, o, 0); return o;
  }));

  const D = maxDepth + 1;
  const G = new Float64Array(D * 18), G0 = new Float64Array(D * 18);
  const V = new Float32Array(D * NP * 3), A = new Float32Array(D * NP);
  const ok = new Uint8Array(D * NP);
  const next = new Int8Array(D);
  const tmp = new Float64Array(6), p3 = new Float32Array(3);
  for (const g of [G, G0]) { g[0] = 1; g[8] = 1; g[16] = 1; }

  const place = (c: number): void => {
    for (let q = 0; q < NP; q++) {
      apply(G, 18 * c, pts, 6 * q, tmp, 0);
      ok[NP * c + q] = embed(tmp, 0, V, 3 * (NP * c + q)) ? 1 : 0;
      apply(G0, 18 * c, pts0, 6 * q, tmp, 0);
      embed(tmp, 0, p3, 0);
      A[NP * c + q] = angleOf(p3);
    }
  };
  const diam = (c: number): number => {
    let m = 0;
    const b = 3 * NP * c;
    for (let i = 0; i < NP; i++) {
      if (!ok[NP * c + i]) return Infinity;
      for (let j = i + 1; j < NP; j++) {
        const dx = V[b + 3 * i] - V[b + 3 * j], dy = V[b + 3 * i + 1] - V[b + 3 * j + 1], dz = V[b + 3 * i + 2] - V[b + 3 * j + 2];
        m = Math.max(m, dx * dx + dy * dy + dz * dz);
      }
    }
    return Math.sqrt(m);
  };
  const emit = (c: number): void => {
    for (let q = 0; q < NP && count < maxPoints; q++) {
      if (!ok[NP * c + q]) continue;
      const s = 3 * (NP * c + q);
      pos[3 * count] = V[s]; pos[3 * count + 1] = V[s + 1]; pos[3 * count + 2] = V[s + 2];
      angle[count] = A[NP * c + q];
      count++;
    }
  };

  place(0);
  next[0] = 0;
  let d = 0;
  while (d >= 0 && count < maxPoints) {
    const k = next[d];
    if (k > 2) { d--; continue; }
    next[d] = k + 1;
    const g0 = 18 * d;
    // k must not be a descent of g:  ⟨g cₖ, x₀⟩ < 0
    apply(G0, g0, T.normals0[k], 0, tmp, 0);
    if (realForm(tmp, 0, T.x0) >= 0) continue;
    // k must be the smallest descent of h = g sₖ: no j < k is a descent of h
    let minimal = true;
    for (let j = 0; j < k && minimal; j++) {
      apply(G0, g0, skc[k][j], 0, tmp, 0);
      if (realForm(tmp, 0, T.x0) > 0) minimal = false;
    }
    if (!minimal) continue;
    const c = d + 1;
    mul(G, g0, T.refl[k], 0, G, 18 * c);
    mul(G0, g0, T.refl0[k], 0, G0, 18 * c);
    place(c);
    if (diam(c) < eps || c >= maxDepth) { emit(c); continue; }
    next[c] = 0; d = c;
  }
  return { pos, angle, count };
}

/** Sample to a point budget (see ch2-ideal-triangle/limitCurve.ts). */
export function sampleCurveBudget(
  T: TriangleData, embed: Embed, angleOf: (p: Float32Array) => number,
  target: number, minEps = 0.002,
): Curve & { eps: number } {
  const run = (eps: number, cap: number) => sampleCurve(T, embed, angleOf, eps, 400, cap);
  const e1 = 0.08, e2 = 0.04;
  const n1 = run(e1, 2_000_000).count, n2 = run(e2, 2_000_000).count;
  const Dm = Math.min(3, Math.max(1, Math.log2(Math.max(n2, 1) / Math.max(n1, 1))));
  let eps = Math.max(minEps, e2 * Math.pow(n2 / target, 1 / Dm));
  const cap = Math.ceil(target * 2.2);
  for (let tries = 0; tries < 6; tries++) {
    const c = run(eps, cap);
    if (c.count < cap) return { ...c, eps };
    eps *= 1.4;
  }
  return { ...run(eps, cap), eps };
}
