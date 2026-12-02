/**
 * The limit curve of ⟨g₁, g₂⟩ ≅ Z/3 ∗ Z/3 acting on RP², sampled evenly.
 *
 * Words are the reduced words of the free product: letters g₁, g₁², g₂, g₂²
 * alternating between the two factors (g₁g₁ = g₁² etc. never appear), so no
 * point is visited twice — unlike the free-group walker in core/, which treats
 * g₁, g₂ as free and revisits points.
 *
 * Sampling is adaptive (the Indra's Pearls depth-first trick): below a word w
 * whose last letter is in factor k, every limit point lies in w·Λ_{k'} where
 * Λ_{k'} is the part of the curve whose addresses start in the other factor.
 * We carry a handful of probe points of Λ_{k'} (attracting fixed points of
 * short loxodromic words starting in that factor) and stop descending once w
 * maps all of them within `eps` of each other in the chart. This keeps the sampling even
 * along the curve, which matters at b = 1: there g₁g₂ is parabolic and a
 * depth-limited orbit would leave visible holes at every cusp, since orbit
 * points creep into a parabolic fixed point only like 1/n.
 */
import type { Mat } from '@/core/matrix';
import { matMul } from '@/core/matrix';

export type V3 = [number, number, number];

const apply = (M: Mat, v: V3): V3 => {
  const x = M[0] * v[0] + M[1] * v[1] + M[2] * v[2];
  const y = M[3] * v[0] + M[4] * v[1] + M[5] * v[2];
  const z = M[6] * v[0] + M[7] * v[1] + M[8] * v[2];
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
};

/** Attracting fixed point of M (power iteration from a generic start). */
export function attractor(M: Mat, iters = 400): V3 {
  let v: V3 = [0.31, -0.57, 0.76];
  for (let i = 0; i < iters; i++) v = apply(M, v);
  return v;
}

/** A projective chart: v ↦ ((e₁·v)/(w·v), (e₂·v)/(w·v)). */
export interface Chart { w: V3; e1: V3; e2: V3 }

export function chartFrom(w: V3): Chart {
  const n = Math.hypot(...w);
  const W: V3 = [w[0] / n, w[1] / n, w[2] / n];
  const t: V3 = Math.abs(W[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const d = t[0] * W[0] + t[1] * W[1] + t[2] * W[2];
  let e1: V3 = [t[0] - d * W[0], t[1] - d * W[1], t[2] - d * W[2]];
  const m = Math.hypot(...e1);
  e1 = [e1[0] / m, e1[1] / m, e1[2] / m];
  const e2: V3 = [W[1] * e1[2] - W[2] * e1[1], W[2] * e1[0] - W[0] * e1[2], W[0] * e1[1] - W[1] * e1[0]];
  return { w: W, e1, e2 };
}

export const project = (c: Chart, v: V3): [number, number] => {
  const z = c.w[0] * v[0] + c.w[1] * v[1] + c.w[2] * v[2];
  return [(c.e1[0] * v[0] + c.e1[1] * v[1] + c.e1[2] * v[2]) / z, (c.e2[0] * v[0] + c.e2[1] * v[1] + c.e2[2] * v[2]) / z];
};

export interface Sample {
  /** unit vectors in R³ (projective points), 3 per point */
  vecs: Float64Array;
  /** which of the four first letters (g₁, g₁², g₂, g₂²) the point's address starts with */
  first: Uint8Array;
  count: number;
}

/** Projective distance between unit vectors: sine of the angle between the lines. */
const pdist = (u: V3, v: V3): number =>
  Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);

/**
 * Sample the limit set. `eps` is a projective distance (sine of an angle on
 * the sphere), so sampling does not depend on the chart; `maxDepth` caps the
 * word length (reached only right at a parabolic point); `cap` bounds the output.
 */
export function sampleLimitSet(g1: Mat, g2: Mat, eps: number, maxDepth = 80, cap = 600_000): Sample {
  const g1s = matMul(g1, g1), g2s = matMul(g2, g2);
  const letters: Mat[] = [g1, g1s, g2, g2s];
  const factor = [0, 0, 1, 1];
  // Probes of Λ starting in factor 0 (g₁ or g₁²) and factor 1: attracting
  // fixed points of the reduced words of length 2 and 4 starting there, minus
  // the words with all exponents equal ((g₁g₂)ⁿ, (g₁²g₂²)ⁿ and their g₂-first
  // versions), which are parabolic at b = 1 and have no attracting point.
  const probes: V3[][] = [[], []];
  for (const len of [2, 4]) {
    for (let m = 0; m < 1 << len; m++) {
      const ex = Array.from({ length: len }, (_, i) => (m >> i) & 1);
      if (ex.every((e) => e === ex[0])) continue;
      for (let k = 0; k < 2; k++) {
        let M = letters[2 * k + ex[0]];
        for (let i = 1; i < len; i++) M = matMul(M, letters[2 * ((k + i) % 2) + ex[i]]);
        probes[k].push(attractor(M));
      }
    }
  }

  const vecs = new Float64Array(cap * 3);
  const first = new Uint8Array(cap);
  let count = 0;
  const emit = (p: V3, f: number): void => {
    if (count >= cap) return;
    vecs[3 * count] = p[0]; vecs[3 * count + 1] = p[1]; vecs[3 * count + 2] = p[2]; first[count] = f; count++;
  };

  // DFS with explicit matrices; W is the product of the word so far.
  const stack: { W: Mat; last: number; depth: number; f: number }[] = [];
  for (let l = 3; l >= 0; l--) stack.push({ W: letters[l], last: l, depth: 1, f: l });
  while (stack.length && count < cap) {
    const { W, last, depth, f } = stack.pop()!;
    const other = 1 - factor[last];
    const P = probes[other].map((v) => apply(W, v));
    let spread = 0;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) spread = Math.max(spread, pdist(P[i], P[j]));
    if (spread < eps || depth >= maxDepth) { emit(P[0], f); emit(P[P.length >> 1], f); continue; }
    for (const l of other === 0 ? [1, 0] : [3, 2]) {
      // renormalise so long words stay in floating range
      const M = matMul(W, letters[l]);
      let s = 0; for (let k = 0; k < 9; k++) s = Math.max(s, Math.abs(M[k]));
      for (let k = 0; k < 9; k++) M[k] /= s;
      stack.push({ W: M, last: l, depth: depth + 1, f });
    }
  }
  return { vecs, first, count };
}
