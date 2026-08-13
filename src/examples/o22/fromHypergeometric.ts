/**
 * The hypergeometric O(2,2) monodromy groups, carried into O(Q) — the bridge
 * from the degree-4 orthogonal atlas table ('d4-o22', 15 groups in
 * examples/hypergeometric/degree-le6) to this family's ruling-circle
 * pipeline. Structurally the o42 bridge (examples/o42/fromHypergeometric)
 * one degree down:
 *
 *   1. the (α, β) companion pair (A, B) preserves SOME integral symmetric
 *      form Q′ of signature (2, 2) — computed EXACTLY by core/invariantForm
 *      (bigint solve of gᵀGg = G; unique by irreducibility of the classified
 *      pairs). Signature (2, 2) is its own sign-flip, so unlike o42 no sign
 *      normalization is needed;
 *   2. core/forms's congruence P (PᵀQP = Q′) conjugates g ↦ PgP⁻¹ into
 *      O(Q), Q = handwritten's `formO22` — the limit set on the two circles
 *      only moves by the induced Möbius maps;
 *   3. the WALK stays the atlas's: the free product {T, B} with T = B·A⁻¹ an
 *      involution (Bajpai–Nitsche), labels WALK_LABELS['free-product'].
 *
 * NEW PHENOMENON here: whenever det A ≠ det B the involution T has
 * det T = −1, i.e. T is ruling-SWAPPING — its orbit hops between the two
 * circles. The circle action's per-generator factorization detects this
 * automatically; `resolveO22Example` reports it in the description.
 */

import { type Mat, matDim, matMul, matInverse, matDet } from '../../core/matrix.ts';
import { invariantFormType } from '../../core/invariantForm.ts';
import type { IMat } from '../../core/exactMatrix.ts';
import { conjugateToForm } from '../../core/forms.ts';
import { hypergeometricMatrices, WALK_LABELS, WALK_FALLBACK } from '../hypergeometric/recipe.ts';
import { examplesInTable } from '../hypergeometric/degree-le6.ts';
import type { AtlasExample } from '../hypergeometric/atlasCatalog.ts';
import { formO22 } from './handwritten.ts';
import { examples, type O22Example } from './catalog.ts';

/** The atlas table this bridge serves. */
export const HYP_O22_TABLE = 'd4-o22';

/** The 15 (α, β) pairs with O(2,2) monodromy, in classification-list order.
 *  Ids ('d4-o22-<n>') are stable — view presets key off them. */
export function hypergeometricO22Examples(): readonly AtlasExample[] {
  return examplesInTable(HYP_O22_TABLE);
}

export interface HypergeometricO22Group {
  atlas: AtlasExample;
  /** The companion pair conjugated into O(Q). */
  A: Mat;
  B: Mat;
  /** T = B·A⁻¹ in the new basis — the free-product involution; det T = −1
   *  exactly when T swaps the two ruling circles. */
  T: Mat;
  /** The congruence used: Pᵀ·Q·P = Q′ and g ↦ P g P⁻¹. */
  P: Mat;
  /** The exact invariant form of the companion pair, as floats. */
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

const groupCache = new Map<string, HypergeometricO22Group>();

/** Build one atlas group in O(Q) coordinates (cached — the exact bigint
 *  solve is per-group work the UI should pay once). */
export function buildHypergeometricO22(id: string): HypergeometricO22Group {
  const hit = groupCache.get(id);
  if (hit) return hit;

  const atlas = hypergeometricO22Examples().find((e) => e.id === id);
  if (!atlas) throw new Error(`fromHypergeometric: unknown ${HYP_O22_TABLE} example '${id}'`);

  const { A, B } = hypergeometricMatrices(atlas.alpha, atlas.beta);
  const found = invariantFormType([toExactInt(A, `${id}: A`), toExactInt(B, `${id}: B`)]);
  if (found.kind !== 'orthogonal' || !found.signature) {
    throw new Error(`fromHypergeometric: ${id} has no symmetric invariant form`);
  }
  const { pos, neg } = found.signature;
  if (!(pos === 2 && neg === 2)) {
    throw new Error(`fromHypergeometric: ${id} has signature (${pos}, ${neg}), expected (2, 2)`);
  }
  const n = matDim(A);
  const Qprime: Mat = new Float64Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) Qprime[r * n + c] = Number(found.form[r][c]);
  }

  const { P, gens } = conjugateToForm([A, B], Qprime, formO22());
  const T = matMul(gens[1], matInverse(gens[0]));
  const built: HypergeometricO22Group = { atlas, A: gens[0], B: gens[1], T, P, Qprime };
  groupCache.set(id, built);
  return built;
}

// ─── Resolver: one id space for the demo and the render script ──────────────

const exampleCache = new Map<string, O22Example>();

/**
 * Resolve an example id from EITHER source: the hand-built catalog, or the
 * d4-o22 atlas table (built via the bridge, walked as the free product
 * {T, B} with per-code labels WALK_LABELS['free-product'] and the atlas's
 * fallback word T·B). Returns undefined for unknown ids.
 */
export function resolveO22Example(id: string): O22Example | undefined {
  const hand = examples().find((e) => e.id === id);
  if (hand) return hand;
  const cached = exampleCache.get(id);
  if (cached) return cached;
  const atlas = hypergeometricO22Examples().find((e) => e.id === id);
  if (!atlas) return undefined;

  const g = buildHypergeometricO22(id);
  const tSwaps = matDet(g.T) < 0;
  const built: O22Example = {
    id,
    label: `${HYP_O22_TABLE} ${atlas.label} — α=(${atlas.alpha.join(', ')}), β=(${atlas.beta.join(', ')})`,
    description:
      `Hypergeometric monodromy ⟨A, B⟩ of α=(${atlas.alpha.join(', ')}), ` +
      `β=(${atlas.beta.join(', ')}), conjugated from its exact invariant form ` +
      `into O(Q); walked as the free product {T = B·A⁻¹ (involution` +
      `${tSwaps ? ', RULING-SWAPPING — one orbit visits both circles' : ''}), B}.`,
    generators: [g.T, g.B],
    involutions: [true, false],
    labels: WALK_LABELS['free-product'],
    rulingFallbackWord: WALK_FALLBACK['free-product'],
  };
  exampleCache.set(id, built);
  return built;
}
