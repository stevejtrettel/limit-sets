/**
 * Convex projective structures on hyperbolic triangle orbifolds: Vinberg's
 * construction from a Cartan matrix, for every Coxeter triangle group.
 *
 * Labelling. The group is ⟨r₁, r₂, r₃ | rᵢ², (r₁r₂)^p, (r₂r₃)^q, (r₃r₁)^r⟩, so
 * m₁₂ = p, m₂₃ = q, m₃₁ = r; the fundamental triangle has angle π/p at the
 * vertex v₁₂ = {α₁ = α₂ = 0}, π/q at v₂₃, π/r at v₃₁.
 *
 * Construction (Vinberg 1971). A Cartan matrix A = (aᵢⱼ) has aᵢᵢ = 2,
 * aᵢⱼ < 0 for i ≠ j and aᵢⱼaⱼᵢ = 4cos²(π/mᵢⱼ). Realise it by covectors αᵢ and
 * vectors vᵢ with αᵢ(vⱼ) = aᵢⱼ; the reflections are rᵢ = I − vᵢ ⊗ αᵢ
 * (rᵢvᵢ = −vᵢ, rᵢ fixes the line αᵢ = 0, rᵢ² = I since αᵢ(vᵢ) = 2). When A
 * has rank 3 the triple (r₁, r₂, r₃) is determined up to conjugacy by A up to
 * diagonal conjugation A ↦ DAD⁻¹, and the only invariant of that is the cyclic
 * product ρ = a₁₂a₂₃a₃₁ (its partner a₂₁a₃₂a₁₃ = ∏ 4cos²(π/mᵢⱼ) / ρ). We use
 *
 *     t = ½ log( a₁₂a₂₃a₃₁ / a₂₁a₃₂a₁₃ ),
 *
 * realised by a₁₂ = a₂₁ = −2cos(π/p), a₂₃ = −2cos(π/q)e^{t/2},
 * a₃₂ = −2cos(π/q)e^{−t/2}, a₃₁ = −2cos(π/r)e^{t/2}, a₁₃ = −2cos(π/r)e^{−t/2}.
 * t = 0 is the symmetric Cartan matrix: A is then the Gram matrix of the Tits
 * form, of signature (2,1) exactly when 1/p + 1/q + 1/r < 1, the group
 * preserves the conic it defines, and this is the hyperbolic (Fuchsian) point.
 * t ↦ −t is A ↦ Aᵀ, the dual representation (rᵢ ↦ rᵢ⁻ᵀ), so Ω₋ₜ = Ωₜ*.
 * det A = 8 − 2Σ4cos²(π/mᵢⱼ) − 16∏cos(π/mᵢⱼ)·cosh t < 0 for every real t, so
 * A always has rank 3; A is of negative type, and by Vinberg the group acts
 * properly on a properly convex domain Ω for every t ∈ ℝ.
 *
 * Trace check: tr(r₁r₂r₃) = Σ4cos²(π/mᵢⱼ) − 3 − a₁₂a₂₃a₃₁
 *            = Σ4cos²(π/mᵢⱼ) − 3 + 8∏cos(π/mᵢⱼ)·eᵗ.
 *
 * If some mᵢⱼ = 2 then aᵢⱼaⱼᵢ = 0 with both ≤ 0 forces aᵢⱼ = aⱼᵢ = 0, so
 * ρ = 0 and there is no parameter: the right-angled triangle groups are rigid.
 *
 * Chart. ⟨r₁, r₂⟩ is the finite dihedral group of order 2p; it fixes the
 * vertex v₁₂ and preserves the line P(span(v₁, v₂)). Coordinates: v₁₂ =
 * (0, 0, 1), span(v₁, v₂) = {z = 0} with an ⟨r₁, r₂⟩-invariant Euclidean
 * metric. In the chart z = 1, r₁ is the Euclidean reflection in y = 0 and r₂
 * the reflection in the line at angle π/p through the origin, for every t.
 * For p ≥ 3 the line z = 0 misses the closure of Ω (a rotation of order p ≥ 3
 * of RP¹ has no invariant segment or point), so Ω sits in the chart. What is
 * left is the centraliser diag(1, 1, λ), a rescaling of the chart; it is fixed
 * by putting the third mirror α₃ = 0 at Euclidean distance 1 from the origin.
 */

import type { Mat } from '../../../core/matrix.ts';

export type Triple = readonly [number, number, number];

/** The Cartan matrix (rows i, columns j: aᵢⱼ = αᵢ(vⱼ)) for (p,q,r) at t. */
export function vinbergCartan(m: Triple, t: number): number[][] {
  const [p, q, r] = m;
  const cp = Math.cos(Math.PI / p), cq = Math.cos(Math.PI / q), cr = Math.cos(Math.PI / r);
  const e = Math.exp(t / 2);
  return [
    [2, -2 * cp, (-2 * cr) / e],
    [-2 * cp, 2, -2 * cq * e],
    [-2 * cr * e, (-2 * cq) / e, 2],
  ];
}

/** True when (p,q,r) is hyperbolic, 1/p + 1/q + 1/r < 1. */
export const isHyperbolic = (m: Triple): boolean => 1 / m[0] + 1 / m[1] + 1 / m[2] < 1;

/** True when the triangle group has a 1-parameter family of convex projective
 *  structures in this construction: hyperbolic, and no right angle. */
export const isDeformable = (m: Triple): boolean => isHyperbolic(m) && m.every((k) => k >= 3);

/** The conjugation invariant t of a reflection triple, from its Cartan matrix. */
export function cartanParameter(A: readonly (readonly number[])[]): number {
  return 0.5 * Math.log((A[0][1] * A[1][2] * A[2][0]) / (A[1][0] * A[2][1] * A[0][2]));
}

export interface VinbergTriangle {
  m: Triple;
  t: number;
  A: number[][];
  /** covectors αᵢ (mirror of rᵢ is αᵢ = 0) */
  alpha: [number[], number[], number[]];
  /** vectors vᵢ (rᵢvᵢ = −vᵢ) */
  v: [number[], number[], number[]];
  /** r₁, r₂, r₃ = I − vᵢ ⊗ αᵢ, flat row-major */
  generators: [Mat, Mat, Mat];
}

/**
 * The reflection triple in the centred chart (see the header): r₁, r₂ fixed
 * Euclidean reflections through the origin, the vertex v₁₂ at the origin, the
 * fundamental triangle in the sector 0 < θ < π/p, the mirror of r₃ at distance 1.
 * Needs p ≥ 3 for the chart to contain Ω.
 */
export function vinbergTriangle(m: Triple, t: number): VinbergTriangle {
  const A = vinbergCartan(m, t);
  const s = Math.sin(Math.PI / m[0]), c = Math.cos(Math.PI / m[0]);
  const v1 = [0, 1, 0], al1 = [0, 2, 0];
  const v2 = [s, -c, 0], al2 = [2 * s, -2 * c, 0];
  // v₃ = (x, y, z) with α₁(v₃) = a₁₃, α₂(v₃) = a₂₃
  const y3 = A[0][2] / 2;
  const x3 = (A[1][2] / 2 + c * y3) / s;
  // α₃ = (u, w, h) with α₃(v₁) = a₃₁, α₃(v₂) = a₃₂, at distance 1 from the origin
  const w = A[2][0];
  const u = (A[2][1] + c * w) / s;
  // h > 0 puts the fundamental triangle in the sector 0 < θ < π/p, where
  // α₁, α₂, α₃ ≥ 0 (h < 0 is the point reflection of the same picture).
  const h = Math.hypot(u, w);
  const z3 = (2 - u * x3 - w * y3) / h;
  const v3 = [x3, y3, z3], al3 = [u, w, h];
  const refl = (v: number[], a: number[]): Mat => {
    const M = new Float64Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[3 * i + j] = (i === j ? 1 : 0) - v[i] * a[j];
    return M;
  };
  return {
    m, t, A,
    alpha: [al1, al2, al3],
    v: [v1, v2, v3],
    generators: [refl(v1, al1), refl(v2, al2), refl(v3, al3)],
  };
}

/** Steve's (3,3,4) family (data.ts, triangle334Matrices(d), labelled there with
 *  (M₁M₂)³ = (M₁M₃)³ = (M₂M₃)⁴ = I, i.e. (p,q,r) = (3,4,3) here) has
 *  tr(M₁M₂M₃) = 1 + √2·eᵗ, which gives t(d) = log(√2(2d − 1)/(2 − d)) for
 *  ½ < d < 2; the Fuchsian point t = 0 is d = (2 + 3√2)/7. */
export const tOfSteve334 = (d: number): number => Math.log((Math.SQRT2 * (2 * d - 1)) / (2 - d));
