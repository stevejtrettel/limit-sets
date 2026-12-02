/**
 * Adaptive sampling of an ideal triangle group's limit curve.
 *
 * A breadth-first orbit of one seed is badly non-uniform here: every ιᵢιⱼ is
 * parabolic, so word length is a terrible proxy for size near the (dense set
 * of) cusps and the orbit comes out as disconnected clumps. Instead, walk the
 * reduced words g (no letter twice in a row — the group is Z/2 ∗ Z/2 ∗ Z/2),
 * track the image triangle g·{p₁, p₂, p₃} of the ideal vertices, and stop
 * descending once it is smaller than ε in the picture. The leaves' vertices
 * then sample the whole curve at spacing ≲ ε, cusps included.
 *
 * ι_k fixes p_i, p_j (i, j ≠ k: it is the reflection in the complex line
 * through them), so passing from g to gι_k moves only one vertex image:
 * (gι_k)·p_k = g·(ι_k p_k).
 *
 * A second group (the R-Fuchsian one, A = 0) is walked in lockstep with the
 * same words, so every sampled point also knows where its partner sits on the
 * round circle: that is the boundary map, used for colour.
 */
import type { CMat } from '@/core/complexMatrix';
import type { CVec3 } from '@/examples/complex-hyperbolic/hermitian';

export type Embed = (v: Float64Array, off: number, out: Float32Array, o: number) => boolean;

export interface Curve { pos: Float32Array; angle: Float32Array; count: number }

/** dst(18) = P · Q for flat interleaved complex 3×3. */
function mul(P: Float64Array, po: number, Q: CMat, dst: Float64Array, d: number): void {
  let mx = 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    let re = 0, im = 0;
    for (let k = 0; k < 3; k++) {
      const a = P[po + 2 * (3 * r + k)], b = P[po + 2 * (3 * r + k) + 1];
      const x = Q[2 * (3 * k + c)], y = Q[2 * (3 * k + c) + 1];
      re += a * x - b * y; im += a * y + b * x;
    }
    dst[d + 2 * (3 * r + c)] = re; dst[d + 2 * (3 * r + c) + 1] = im;
    mx = Math.max(mx, Math.abs(re), Math.abs(im));
  }
  if (mx > 1e6) for (let i = 0; i < 18; i++) dst[d + i] /= mx;   // projective: rescale freely
}

/** dst(6) = M · v. */
function apply(M: Float64Array, mo: number, v: Float64Array, dst: Float64Array, d: number): void {
  for (let r = 0; r < 3; r++) {
    let re = 0, im = 0;
    for (let k = 0; k < 3; k++) {
      const a = M[mo + 2 * (3 * r + k)], b = M[mo + 2 * (3 * r + k) + 1];
      re += a * v[2 * k] - b * v[2 * k + 1]; im += a * v[2 * k + 1] + b * v[2 * k];
    }
    dst[d + 2 * r] = re; dst[d + 2 * r + 1] = im;
  }
}

export function sampleCurve(
  refl: readonly CMat[], verts: readonly CVec3[],
  refl0: readonly CMat[], verts0: readonly CVec3[],
  embed: Embed, angleOf: (p: Float32Array) => number,
  eps: number, maxDepth = 600, maxPoints = 700_000,
): Curve {
  const pos = new Float32Array(maxPoints * 3);
  const angle = new Float32Array(maxPoints);
  let count = 0;
  // moved vertex ι_k p_k, precomputed
  const kp = verts.map((p, k) => { const o = new Float64Array(6); apply(refl[k], 0, p, o, 0); return o; });
  const kp0 = verts0.map((p, k) => { const o = new Float64Array(6); apply(refl0[k], 0, p, o, 0); return o; });

  const D = maxDepth + 1;
  const G = new Float64Array(D * 18), G0 = new Float64Array(D * 18);
  const V = new Float32Array(D * 9);      // embedded triangle per depth (A)
  const V0 = new Float32Array(D * 9);     // embedded triangle per depth (A = 0)
  const last = new Int8Array(D), next = new Int8Array(D);
  const tmp = new Float64Array(6);
  const p3 = new Float32Array(3);

  // root: identity
  for (const g of [G, G0]) { g[0] = 1; g[8] = 1; g[16] = 1; }
  for (let k = 0; k < 3; k++) {
    embed(verts[k], 0, V, 3 * k);
    embed(verts0[k], 0, V0, 3 * k);
  }
  last[0] = -1; next[0] = 0;

  const emit = (d: number): void => {
    for (let k = 0; k < 3 && count < maxPoints; k++) {
      pos[3 * count] = V[9 * d + 3 * k]; pos[3 * count + 1] = V[9 * d + 3 * k + 1]; pos[3 * count + 2] = V[9 * d + 3 * k + 2];
      p3[0] = V0[9 * d + 3 * k]; p3[1] = V0[9 * d + 3 * k + 1]; p3[2] = V0[9 * d + 3 * k + 2];
      angle[count] = angleOf(p3);
      count++;
    }
  };
  const diam = (d: number): number => {
    let m = 0;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
      const dx = V[9 * d + 3 * i] - V[9 * d + 3 * j], dy = V[9 * d + 3 * i + 1] - V[9 * d + 3 * j + 1], dz = V[9 * d + 3 * i + 2] - V[9 * d + 3 * j + 2];
      m = Math.max(m, dx * dx + dy * dy + dz * dz);
    }
    return Math.sqrt(m);
  };

  let d = 0;
  while (d >= 0 && count < maxPoints) {
    let k = next[d];
    if (k === last[d]) k++;
    if (k > 2) { d--; continue; }
    next[d] = k + 1;
    const c = d + 1;
    // child g·ι_k
    mul(G, 18 * d, refl[k], G, 18 * c);
    mul(G0, 18 * d, refl0[k], G0, 18 * c);
    for (let i = 0; i < 9; i++) { V[9 * c + i] = V[9 * d + i]; V0[9 * c + i] = V0[9 * d + i]; }
    apply(G, 18 * d, kp[k], tmp, 0);
    if (!embed(tmp, 0, V, 9 * c + 3 * k)) continue;
    apply(G0, 18 * d, kp0[k], tmp, 0);
    embed(tmp, 0, V0, 9 * c + 3 * k);
    if (diam(c) < eps || c >= maxDepth) { emit(c); continue; }
    last[c] = k; next[c] = 0; d = c;
  }
  return { pos, angle, count };
}

/**
 * Sample with a point budget instead of a fixed ε. Near A* the curve's
 * dimension climbs and N(ε) ~ ε^−D blows up, so estimate D from two coarse
 * passes and pick ε to land near `target` points; if the walk would truncate
 * (which would drop a piece of the curve, not thin it), coarsen and retry.
 */
export function sampleCurveBudget(
  refl: readonly CMat[], verts: readonly CVec3[],
  refl0: readonly CMat[], verts0: readonly CVec3[],
  embed: Embed, angleOf: (p: Float32Array) => number,
  target: number, minEps = 0.0025,
): Curve & { eps: number } {
  const run = (eps: number, cap: number) => sampleCurve(refl, verts, refl0, verts0, embed, angleOf, eps, 600, cap);
  const e1 = 0.08, e2 = 0.04;
  const n1 = run(e1, 1_000_000).count, n2 = run(e2, 1_000_000).count;
  const D = Math.min(3, Math.max(1, Math.log2(Math.max(n2, 1) / Math.max(n1, 1))));
  let eps = Math.max(minEps, e2 * Math.pow(n2 / target, 1 / D));
  const cap = Math.ceil(target * 2.2);
  for (let tries = 0; tries < 6; tries++) {
    const c = run(eps, cap);
    if (c.count < cap) return { ...c, eps };
    eps *= 1.4;
  }
  return { ...run(eps, cap), eps };
}
