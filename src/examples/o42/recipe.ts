/**
 * O(4,2) isotropic-Grassmannian recipe — a generating set in O(Q) → the two
 * actions of one group, plus seeding. A USE of core (matrixAction +
 * grassmannian + seed), no data of its own; the groups come from
 * ./fromHypergeometric (the atlas's 154, conjugated into O(Q)) or any other
 * source of Q-preserving matrices.
 *
 * One alphabet, two representations of the same walk:
 *   - `vecAction`   on R⁶  — spectra live here (word matrices are the true
 *                            group elements); used for the P₂-proximal word
 *                            search and by any RP⁵ picture.
 *   - `planeAction` on 6×2 — the orbit engine for Iso₂; states are
 *                            column-stacked Stiefel frames (see
 *                            core/grassmannian).
 *
 * Seeding is `seedPlaneFromLoxodromic` with the gap-after-λ₂ criterion: the
 * attracting fixed 2-plane of a P₂-proximal g ∈ O(Q) is AUTOMATICALLY
 * isotropic — Q(vᵢ, vⱼ) = 0 for eigenvectors unless λᵢλⱼ = 1, and the
 * reciprocal-pairing of the O(4,2) spectrum forces |λ₁| ≥ |λ₂| > 1, so no
 * product of top eigenvalues is 1. The gates verify this numerically rather
 * than trusting the argument (scripts/tests/o42-gates.ts).
 */

import type { Mat } from '../../core/matrix.ts';
import type { GroupAction } from '../../core/group.ts';
import { makeMatrixAction, pairWithInverses, freeLabels, type Alphabet } from '../../core/matrixAction.ts';
import { makePlaneAction, makeIsotropicRefine, type PlaneAction } from '../../core/grassmannian.ts';
import { Q_O42 } from './handwritten.ts';
import { seedPlaneFromLoxodromic, makeProximalGapCriterion, type Seed } from '../../core/seed.ts';

/** Loxodromic `expand` floor for this family. Its groups are rich in
 *  quasi-unipotent elements (the notebook's generators ARE unipotent 6×6s;
 *  hypergeometric words like T·B are parabolic), and numeric root-finding
 *  scatters an m-fold unit root by ~ε^(1/m) ≈ 2.15e-3 for m = 6 — above
 *  seed.ts's default 1.001 floor, so such a word would masquerade as
 *  P₂-proximal and subspace iteration would stall on it (see seed.ts
 *  CriterionOpts). 1.01 clears the scatter with room to spare. */
const EXPAND_O42 = 1.01;

export interface O42Actions {
  vecAction: GroupAction;
  planeAction: PlaneAction;
}

/**
 * Both actions from one shared Alphabet — whichever generating set the caller
 * chose to WALK (a free {g, g⁻¹} pairing, or e.g. the hypergeometric
 * free-product {T, B, B⁻¹}). The plane action's normalize is Stiefel
 * orthonormalization FOLLOWED by one Newton step back onto the isotropic locus
 * (see core/grassmannian's `makeIsotropicRefine`): each apply injects ~ε of
 * isotropy error and high-cond generators amplify it by cond(g) per letter
 * along gᵈ branches (≈ 90 for the unipotent demo pair), so without per-step
 * correction depth-8 states drift O(1) off Iso₂.
 */
export function o42ActionsFromAlphabet(alph: Alphabet): O42Actions {
  const base = makePlaneAction(alph, 2);
  const refine = makeIsotropicRefine(Q_O42, 2);
  const baseNormalize = base.normalize!;
  return {
    vecAction: makeMatrixAction(alph),
    planeAction: {
      ...base,
      normalize: (buf, off) => {
        baseNormalize(buf, off);
        refine(buf, off);
      },
    },
  };
}

/** Walk free on a plain generator list: {g, g⁻¹} per generator (the gates'
 *  engine-reference pair uses this; the atlas groups walk their free-product
 *  alphabet via `o42ActionsFromAlphabet`). */
export function o42Actions(generators: readonly Mat[]): O42Actions {
  return o42ActionsFromAlphabet(pairWithInverses(generators as Mat[]));
}

/** Seed the Iso₂ limit set: shortest P₂-proximal word, subspace-iterated to
 *  its attracting 2-plane. Pass `labels` for non-free alphabets (the default
 *  free-pairing labels only make sense when every generator is paired with a
 *  distinct inverse). */
export function seedO42(
  actions: O42Actions,
  opts: {
    iters?: number; maxLen?: number; fallbackWord?: readonly number[];
    labels?: readonly string[];
  } = {},
): Seed {
  const labels = opts.labels ??
    (actions.vecAction.numGenerators % 2 === 0
      ? freeLabels(actions.vecAction.numGenerators / 2)
      : undefined);
  return seedPlaneFromLoxodromic(actions.vecAction, actions.planeAction, {
    criterion: makeProximalGapCriterion(actions.planeAction.k, { expand: EXPAND_O42 }),
    ...opts,
    labels,
  });
}
