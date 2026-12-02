/**
 * The James–Marit groups for the gallery, from the repo's construction
 * (examples/james-marit): the fixed SO(2,1) punctured-torus rep ρ, the twist
 * χ = exp(−φ) with φ(a) = s·ℓ(a), φ(b) = 0, and the 3-dimensional space of
 * cocycles v with v_[a,b] = 0.
 *
 * The cocycle basis is adapted: e₁ spans the coboundaries inside that space
 * (v_g = u(B_g − I) with u fixed by the commutator — conjugation by a shear
 * (y, t) ↦ (y, t + u·y), i.e. a projective change of coordinates), and e₂, e₃
 * are an orthonormal complement — the deformations that are not changes of
 * coordinates.
 */
import { type Mat, matInverse, matMul } from '../../src/core/matrix.ts';
import { DEFAULT_REP, defaultMultipliers } from '../../src/examples/james-marit/so21Rep.ts';
import { makeCohomology } from '../../src/examples/james-marit/cohomology.ts';
import { cocycleSpace, commutatorBottomRowNorm, type Vec6 } from '../../src/examples/james-marit/cocycle.ts';
import { scaledBlocks } from '../../src/examples/james-marit/recipe.ts';
import type { Gen } from './curve.ts';

export interface JMGroup { gens: Gen[]; basis: Vec6[]; residual: number }

const dot = (a: readonly number[], b: readonly number[]): number => a.reduce((s, x, i) => s + x * b[i], 0);

export function jamesMaritGroup(s: number): JMGroup {
  const { kA, kB } = defaultMultipliers(DEFAULT_REP);
  const blocks = scaledBlocks(DEFAULT_REP, makeCohomology(kA, kB, s));
  const space = cocycleSpace(blocks.A, blocks.B);
  if (space.basis.length !== 3) throw new Error(`cocycle space has dim ${space.basis.length}, expected 3`);

  // coboundary: u with u·C = u, C = B_[a,b]; u = w (C − I)² for generic w
  const Ai = matInverse(blocks.A), Bi = matInverse(blocks.B);
  const C = matMul(matMul(matMul(blocks.A, blocks.B), Ai), Bi);
  const N = Float64Array.from(C); for (let i = 0; i < 3; i++) N[4 * i] -= 1;
  let u = [0.3, -0.2, 0.5];
  for (let it = 0; it < 2; it++) u = [0, 1, 2].map((c) => u[0] * N[c] + u[1] * N[3 + c] + u[2] * N[6 + c]);
  const rowTimes = (x: number[], M: Mat): number[] => [0, 1, 2].map((c) => x[0] * M[c] + x[1] * M[3 + c] + x[2] * M[6 + c]);
  const cb = [...rowTimes(u, blocks.A).map((x, i) => x - u[i]), ...rowTimes(u, blocks.B).map((x, i) => x - u[i])];
  const e1 = cb.map((x) => x / Math.hypot(...cb));
  // orthonormal complement of e₁ inside the cocycle space
  const rest: number[][] = [];
  for (const b of space.basis) {
    const v = [...b];
    for (const e of [e1, ...rest]) { const d = dot(v, e); for (let i = 0; i < 6; i++) v[i] -= d * e[i]; }
    const n = Math.hypot(...v);
    if (n > 1e-8 && rest.length < 2) rest.push(v.map((x) => x / n));
  }
  const basis = [e1, ...rest] as unknown as Vec6[];
  let residual = 0;
  for (const v of basis) residual = Math.max(residual, commutatorBottomRowNorm(blocks.A, blocks.B, v));

  const gen = (Bm: Mat, which: 0 | 1, inverse: boolean): Gen => {
    const B = inverse ? matInverse(Bm) : Float64Array.from(Bm);
    const r = new Float64Array(9);
    basis.forEach((v, i) => {
      const row = [v[3 * which], v[3 * which + 1], v[3 * which + 2]];
      const rr = inverse ? rowTimes(row, B).map((x) => -x) : row;      // [B 0; r 1]⁻¹ = [B⁻¹ 0; −rB⁻¹ 1]
      r.set(rr, 3 * i);
    });
    return { B, r };
  };
  return {
    gens: [gen(blocks.A, 0, false), gen(blocks.A, 0, true), gen(blocks.B, 1, false), gen(blocks.B, 1, true)],
    basis,
    residual,
  };
}
