/**
 * The tiling of a convex projective domain Ω ⊂ RP² by copies of a Coxeter
 * group's fundamental triangle.
 *
 * For reflections r₁, r₂, r₃ ∈ SL±(3,R) (eigenvalues 1, 1, −1), the mirror of
 * r_i is the line α_i = 0, where α_i is the (−1)-eigencovector (α_i r_i = −α_i).
 * The fundamental triangle T has vertices v_ij = α_i × α_j. Vinberg: when the
 * group is discrete and T is a fundamental domain, ∪ g·T is a convex domain Ω
 * and the limit set is ∂Ω. We enumerate group elements breadth first (deduped
 * by where they send an interior point of T) and stop refining tiles once they
 * are smaller than ε in the affine chart.
 */
import type { Mat } from '@/core/matrix';

export interface Tiling {
  /** chart xy of each tile's three vertices, 6 floats per tile */
  tris: Float32Array;
  /** +1 / −1: parity of the word (sign of det) */
  parity: Int8Array;
  count: number;
}

const cross = (a: number[], b: number[]): number[] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** (−1)-eigencovector of a reflection: null vector of (Mᵀ + I). */
function mirror(M: Mat): number[] {
  const rows = [0, 1, 2].map((i) => [0, 1, 2].map((j) => M[3 * j + i] + (i === j ? 1 : 0)));
  let best = [0, 0, 0], bn = 0;
  for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
    const c = cross(rows[i], rows[j]);
    const n = Math.hypot(c[0], c[1], c[2]);
    if (n > bn) { bn = n; best = c.map((x) => x / n); }
  }
  return best;
}

function mul3(A: Float64Array, B: Mat): Float64Array {
  const C = new Float64Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j];
  return C;
}
const det3 = (A: Float64Array): number =>
  A[0] * (A[4] * A[8] - A[5] * A[7]) - A[1] * (A[3] * A[8] - A[5] * A[6]) + A[2] * (A[3] * A[7] - A[4] * A[6]);

export function tile(gens: readonly Mat[], scale: number, eps: number, maxTiles = 120_000): Tiling {
  const al = gens.map(mirror);
  const verts = [cross(al[1], al[2]), cross(al[2], al[0]), cross(al[0], al[1])].map((v) => (v[2] < 0 ? v.map((x) => -x) : v));
  const c = [0, 1, 2].map((i) => verts[0][i] / verts[0][2] + verts[1][i] / verts[1][2] + verts[2][i] / verts[2][2]);

  const tris = new Float32Array(maxTiles * 6);
  const parity = new Int8Array(maxTiles);
  let count = 0;
  const seen = new Set<string>();
  const img = (g: Float64Array, v: number[], out: number[]): void => {
    const x = g[0] * v[0] + g[1] * v[1] + g[2] * v[2];
    const y = g[3] * v[0] + g[4] * v[1] + g[5] * v[2];
    const z = g[6] * v[0] + g[7] * v[1] + g[8] * v[2];
    out[0] = (x / z) * scale; out[1] = (y / z) * scale;
  };
  const p = [0, 0], q = [0, 0], r = [0, 0], k = [0, 0];
  let frontier: Float64Array[] = [Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1])];
  img(frontier[0], c, k);
  seen.add(`${Math.round(k[0] * 1e7)},${Math.round(k[1] * 1e7)}`);
  const emit = (g: Float64Array): number => {
    img(g, verts[0], p); img(g, verts[1], q); img(g, verts[2], r);
    if (count < maxTiles) {
      tris.set([p[0], p[1], q[0], q[1], r[0], r[1]], 6 * count);
      parity[count] = det3(g) > 0 ? 1 : -1;
      count++;
    }
    return Math.max(Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(q[0] - r[0], q[1] - r[1]), Math.hypot(r[0] - p[0], r[1] - p[1]));
  };
  emit(frontier[0]);
  while (frontier.length && count < maxTiles) {
    const next: Float64Array[] = [];
    for (const g of frontier) {
      for (const M of gens) {
        const h = mul3(g, M);
        // keep the matrix well scaled (projective)
        let mx = 0; for (let i = 0; i < 9; i++) mx = Math.max(mx, Math.abs(h[i]));
        if (mx > 1e6) for (let i = 0; i < 9; i++) h[i] /= mx;
        img(h, c, k);
        const key = `${Math.round(k[0] * 1e7)},${Math.round(k[1] * 1e7)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (emit(h) > eps) next.push(h);
      }
    }
    frontier = next;
  }
  return { tris, parity, count };
}
