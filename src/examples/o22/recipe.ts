/**
 * O(2,2) recipe — catalog row → the two actions of one group, plus seeding.
 * Structurally identical to the O(4,2) recipe (one alphabet; vecAction on R⁴
 * for spectra, planeAction on 4×k Stiefel frames for the orbit, with
 * per-step isotropy refinement) — see examples/o42/recipe for the full
 * commentary. Two pipelines share the machinery, differing only in k:
 *   - quadric  (o22Actions, k = 1): states are isotropic LINES on the null
 *     quadric — unit vectors kept exactly on {Q(v,v) = 0};
 *   - Iso₂     (o22RulingActions, k = 2): states ARE isotropic 2-planes —
 *     4×2 frames on the partial flag variety (two circles), seeded
 *     generically by `seedO22Planes` and classified per point at picture
 *     time.
 */

import type { Mat } from '../../core/matrix.ts';
import type { GroupAction } from '../../core/group.ts';
import { makeMatrixAction, generatingSet } from '../../core/matrixAction.ts';
import {
  makePlaneAction, makeIsotropicRefine, type PlaneAction,
} from '../../core/grassmannian.ts';
import { seedPlaneFromLoxodromic, makeProximalGapCriterion, type Seed } from '../../core/seed.ts';
import { formO22, isoChartSpec, rulingChartSpec } from './handwritten.ts';

/** Loxodromic `expand` floor. A 4×4 unipotent's char-poly root scatter is
 *  ~ε^(1/4) ≈ 1e-4, well below seed.ts's default 1.001 floor — but keep the
 *  floor explicit here so it is one obvious knob if this family's groups turn
 *  out to need it (o42 needed 1.01 for its 6×6 scatter). */
const EXPAND_O22 = 1.001;

export interface O22Actions {
  vecAction: GroupAction;
  planeAction: PlaneAction;
  /** Display labels in generator-code order (free gens contribute g, g⁻¹;
   *  involutions one code). */
  labels: readonly string[];
}

/** One alphabet, two representations: the vector action on R⁴ plus the
 *  Gr(k, 4) action whose normalize is Gram–Schmidt + one Newton step back
 *  onto the isotropic locus of Q. `involutions[i]` marks generator i as its
 *  own inverse (one alphabet code instead of a {g, g⁻¹} pair) — used by
 *  catalog groups containing the ruling swap. */
function actionsOfK(
  generators: readonly Mat[], involutions: readonly boolean[] | undefined, k: number,
): O22Actions {
  const alph = generatingSet(generators.map((M, i) => ({ M, involution: involutions?.[i] })));
  const names = 'abcdefgh';
  const labels: string[] = [];
  generators.forEach((_, i) => {
    if (involutions?.[i]) labels.push(names[i]);
    else labels.push(names[i], `${names[i]}⁻¹`);
  });
  const base = makePlaneAction(alph, k);
  const refine = makeIsotropicRefine(formO22(), k);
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
    labels,
  };
}

/** The quadric pipeline's actions: states are isotropic LINES (k from the
 *  hand-written chart spec). */
export function o22Actions(
  generators: readonly Mat[], involutions?: readonly boolean[],
): O22Actions {
  return actionsOfK(generators, involutions, isoChartSpec().k);
}

/**
 * The Iso₂ pipeline's actions: states ARE isotropic 2-planes — 4×2 Stiefel
 * frames, k = 2 in Gr(2, 4) — walked on the partial flag variety itself
 * (two circles, classified per point at picture time), where `o22Actions`
 * walks a line of the quadric.
 */
export function o22RulingActions(
  generators: readonly Mat[], involutions?: readonly boolean[],
): O22Actions {
  return actionsOfK(generators, involutions, rulingChartSpec('A').k);
}

/** Seed the Iso₂ limit set: shortest P₂-proximal word, subspace-iterated to
 *  its attracting 2-plane (automatically isotropic — the O(2,2) spectrum
 *  pairs reciprocally exactly as O(4,2)'s does). */
export function seedO22(
  actions: O22Actions,
  opts: {
    iters?: number;
    maxLen?: number;
    fallbackWord?: readonly number[];
    start?: Float64Array;
  } = {},
): Seed {
  return seedPlaneFromLoxodromic(actions.vecAction, actions.planeAction, {
    labels: actions.labels,
    criterion: makeProximalGapCriterion(actions.planeAction.k, { expand: EXPAND_O22 }),
    ...opts,
  });
}

/**
 * Seed ONE plane in Iso₂ the generic way: the shortest word certified
 * P₂-proximal on R⁴ (gap after λ₂), subspace-iterated on a GENERIC 2-plane.
 * The per-step normalize (Gram–Schmidt + isotropy Newton) pulls the iteration
 * onto Iso₂, and the word's contraction lands it at an attracting fixed plane
 * in ONE of the two circles — which circle is decided by the dynamics, not by
 * hand. The orbit of this single seed then lives on the flag variety: one
 * circle for ruling-preserving groups, both when the group contains a swap.
 *
 * Diagonal groups (both factors equal) tie |λ₂| = |λ₃| on R⁴ for EVERY word,
 * so the certified search must fail for them; the catalog's
 * `rulingFallbackWord` carries the seed, and the iteration still converges
 * whenever the fallback word's factors are hyperbolic.
 */
export function seedO22Planes(
  actions: O22Actions,
  opts: { iters?: number; maxLen?: number; fallbackWord?: readonly number[] } = {},
): Seed {
  return seedPlaneFromLoxodromic(actions.vecAction, actions.planeAction, {
    labels: actions.labels,
    criterion: makeProximalGapCriterion(actions.planeAction.k, { expand: EXPAND_O22 }),
    ...opts,
  });
}
