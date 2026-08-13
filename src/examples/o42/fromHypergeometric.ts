/**
 * The hypergeometric O(4,2) monodromy groups, carried into O(Q_O42) — the
 * bridge from the degree-6 orthogonal atlas table ('d6-o42', 154 groups in
 * examples/hypergeometric/degree-le6) to this family's isotropic-Grassmannian
 * pipeline.
 *
 * A hypergeometric group arrives as the integer companion pair (A, B) of its
 * cyclotomic products, preserving SOME integral symmetric form Q′ of signature
 * (4, 2) — a different Q′ for every (α, β), and none of them the anti-diagonal
 * normal form Q_O42 the chart machinery is written against. The bridge:
 *
 *   1. computes Q′ EXACTLY: core/invariantForm solves gᵀGg = G over ℤ on the
 *      integer pair, expecting the unique nondegenerate symmetric solution
 *      (irreducibility of the classified pairs); the sign is normalized so the
 *      signature reads (4, 2), matching Q_O42;
 *   2. conjugates (A, B) into O(Q_O42): core/forms's congruence P (with
 *      PᵀQ_O42P = Q′) gives g ↦ PgP⁻¹ — the limit set in Iso₂ only moves by
 *      the induced projective map, so nothing geometric is lost;
 *   3. hands back the conjugated pair. The WALK stays the atlas's choice: the
 *      free-product alphabet {T, B} with T = B·A⁻¹ an involution, built by the
 *      hypergeometric recipe's `companionPairAlphabet` — which re-verifies the
 *      involution on the conjugated matrices, so a bad congruence fails loudly.
 *
 * Everything here is derived (exact solve + congruence), no hand-written data;
 * the group data is the atlas's and the normal form is ./handwritten's.
 */

import { type Mat, matDim } from '../../core/matrix.ts';
import { invariantFormType } from '../../core/invariantForm.ts';
import type { IMat } from '../../core/exactMatrix.ts';
import { conjugateToForm } from '../../core/forms.ts';
import { hypergeometricMatrices } from '../hypergeometric/recipe.ts';
import { examplesInTable } from '../hypergeometric/degree-le6.ts';
import type { AtlasExample } from '../hypergeometric/atlasCatalog.ts';
import { Q_O42 } from './handwritten.ts';

/** The atlas table this bridge serves. */
export const HYP_O42_TABLE = 'd6-o42';

/** The 154 (α, β) pairs with O(4,2) monodromy, in classification-list order.
 *  Ids ('d6-o42-<n>') are stable — view presets key off them. */
export function hypergeometricO42Examples(): readonly AtlasExample[] {
  return examplesInTable(HYP_O42_TABLE);
}

export interface HypergeometricO42Group {
  atlas: AtlasExample;
  /** The companion pair conjugated into O(Q_O42). Walk them via the
   *  hypergeometric recipe's free-product alphabet {T = B·A⁻¹, B}. */
  A: Mat;
  B: Mat;
  /** The congruence used: Pᵀ·Q_O42·P = Q′ and g ↦ P g P⁻¹. */
  P: Mat;
  /** The exact invariant form of the companion pair (primitive integers,
   *  sign-normalized to signature (4, 2)), as floats. */
  Qprime: Mat;
}

/** A companion matrix of a cyclotomic product is exactly integer; anything
 *  else here is a wrong input, not a rounding question. */
function toExactInt(M: Mat, what: string): IMat {
  const n = matDim(M);
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => {
      const v = M[r * n + c];
      if (!Number.isInteger(v)) {
        throw new Error(`fromHypergeometric: ${what} has non-integer entry ${v} at (${r}, ${c})`);
      }
      return BigInt(v);
    }));
}

const cache = new Map<string, HypergeometricO42Group>();

/**
 * Build one atlas group in O(Q_O42) coordinates (cached — the exact bigint
 * solve is per-group work the UI should pay once).
 */
export function buildHypergeometricO42(id: string): HypergeometricO42Group {
  const hit = cache.get(id);
  if (hit) return hit;

  const atlas = hypergeometricO42Examples().find((e) => e.id === id);
  if (!atlas) throw new Error(`fromHypergeometric: unknown ${HYP_O42_TABLE} example '${id}'`);

  const { A, B } = hypergeometricMatrices(atlas.alpha, atlas.beta);
  const found = invariantFormType([toExactInt(A, `${id}: A`), toExactInt(B, `${id}: B`)]);
  if (found.kind !== 'orthogonal' || !found.signature) {
    throw new Error(`fromHypergeometric: ${id} has no symmetric invariant form`);
  }
  // The form is unique up to sign; read it with signature (4, 2), like Q_O42.
  const { pos, neg } = found.signature;
  const flip = pos === 2 && neg === 4;
  if (!flip && !(pos === 4 && neg === 2)) {
    throw new Error(`fromHypergeometric: ${id} has signature (${pos}, ${neg}), expected (4, 2)`);
  }
  const n = matDim(A);
  const Qprime: Mat = new Float64Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      Qprime[r * n + c] = Number(found.form[r][c]) * (flip ? -1 : 1);
    }
  }

  const { P, gens } = conjugateToForm([A, B], Qprime, Q_O42);
  const built: HypergeometricO42Group = { atlas, A: gens[0], B: gens[1], P, Qprime };
  cache.set(id, built);
  return built;
}
