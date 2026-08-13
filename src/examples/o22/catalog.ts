/**
 * O(2,2) — the catalog of groups whose limit sets we draw on the null
 * QUADRIC Iso₁(R^{2,2}) = {Q(v,v) = 0} ⊂ RP³ ≅ RP¹×RP¹, the full flag
 * variety of O(2,2); limit sets are curves in its 2-dimensional ruling chart.
 *
 * The hand-written mathematical input lives in ./handwritten.ts (from Max's
 * `O22 stuff for steve.nb`); this file only ASSEMBLES catalog entries from
 * it, lazily. Groups arriving with respect to any other signature-(2,2) Gram
 * matrix are carried into O(Q) by core/forms's `conjugateToForm`.
 */

import type { Mat } from '../../core/matrix.ts';
import { demoGenerators, factorPair, rulingSwap, SL2_U, SL2_L, SL2_ID } from './handwritten.ts';

export interface O22Example {
  /** Stable identifier — view presets key off it; never change. */
  id: string;
  label: string;
  description: string;
  /** Generators; the recipe pairs each with its inverse unless flagged as an
   *  involution below. */
  generators: readonly Mat[];
  /** involutions[i] marks generator i as its own inverse (one alphabet code,
   *  no paired inverse) — e.g. the ruling swap S. Omit for all-free. */
  involutions?: readonly boolean[];
  /** Display labels in generator-CODE order (involutions one code, free
   *  generators two). Omit for the default a, a⁻¹, b, … lettering; the
   *  hypergeometric bridge supplies T, B, B⁻¹. */
  labels?: readonly string[];
  /**
   * Apply-order seed word for groups where the certified P₁-proximal search
   * MUST fail — e.g. (Γ, id) groups, whose spectra are doubled (|λ₁| = |λ₂|
   * always) because the attracting object on the quadric is a whole grid
   * line, not a point. Power-iterating this word still lands on the limit
   * set (the attracting eigenplane is isotropic).
   */
  seedFallbackWord?: readonly number[];
  /**
   * Spanning vectors of the frame the fallback iteration starts from. For a
   * degenerate word the attracting object is a FAMILY of fixed flags, and
   * the start picks the member: a trivial factor never moves its coordinate,
   * which keeps its starting value forever — [[0,0,0,1]] (the e₄ flag) pins
   * the frozen coordinate to 0, i.e. the coordinate axis.
   */
  seedStartVectors?: readonly (readonly number[])[];
  /**
   * Apply-order seed word for the ruling-PLANE pipelines (k = 2, see
   * `seedO22Ruling`) when the certified P₂-proximal search must fail.
   * Diagonal groups tie |λ₂| = |λ₃| on R⁴ for every word (both SL₂ factors
   * carry the same spectrum), so no word certifies — but iteration from a
   * ruling basepoint still converges whenever the word's factor is
   * hyperbolic on that circle.
   */
  rulingFallbackWord?: readonly number[];
  /**
   * Cap on the certified-search word length for the plane seeding. Set it
   * when an argument shows the search must fail at EVERY length (the search
   * then exhausts the whole word tree — ~1.7M eigen-solves at the default
   * maxLen 10 over a 5-code alphabet), so failure is cheap to discover.
   */
  rulingSeedMaxLen?: number;
}

let cache: readonly O22Example[] | null = null;

export function examples(): readonly O22Example[] {
  if (!cache) {
    cache = [
      {
        id: 'o22-demo',
        label: 'diagonal SL(2,ℤ) — a = N(1,1), b = aᵀ',
        description:
          'Max’s notebook group: a = N(1,1) ↔ (u, u), b = aᵀ ↔ (l, l) — SL(2,ℤ) ' +
          'embedded diagonally. Limit set = the line v₂ = v₃ (graph of the ' +
          'identity correspondence); each ruling circle fills completely.',
        generators: demoGenerators(),
        rulingFallbackWord: [0, 2],    // b·a ↔ (lu, lu), hyperbolic on both circles
      },
      {
        id: 'o22-demo-swap',
        label: 'diagonal SL(2,ℤ) + ruling swap S',
        description:
          'The demo group extended by the swap involution S (e₂ ↔ e₃, det −1), ' +
          'which exchanges the two circles of Iso₂: the orbit of ONE isotropic ' +
          'plane now fills BOTH rulings. Every word still ties |λ₂| = |λ₃| ' +
          '(even-S words are diagonal, odd-S words square to diagonal), so the ' +
          'plane seed uses the fallback.',
        generators: [...demoGenerators(), rulingSwap()],
        involutions: [false, false, true],
        rulingFallbackWord: [0, 2],
        rulingSeedMaxLen: 4,    // parity ⇒ certified search fails at all lengths
      },
      {
        id: 'o22-schottky-pair',
        label: 'Schottky pair (ρ_L, ρ_R) — Cantor sets on both circles',
        description:
          'Two DIFFERENT free Fuchsian (Schottky-type) groups yoked generator-' +
          'to-generator: a = (X, X′), b = (Y, Y′), where X = diag(3, 1/3), ' +
          'Y = its conjugate by a 45° rotation, and (X′, Y′) the same shape at ' +
          'λ = 4. All four factors hyperbolic with transverse axes and strong ' +
          'enough translation to ping-pong, so circle A carries Λ⟨X,Y⟩ and ' +
          'circle B carries Λ⟨X′,Y′⟩ — two DIFFERENT Cantor sets, the two ' +
          'shadows of the boundary correspondence between the factor groups. ' +
          '(At λ = 2 the primed pair stops being discrete and circle B fills.)',
        generators: [
          factorPair([[3, 0], [0, 1 / 3]], [[4, 0], [0, 1 / 4]]),
          factorPair([[5 / 3, 4 / 3], [4 / 3, 5 / 3]], [[17 / 8, 15 / 8], [15 / 8, 17 / 8]]),
        ],
      },
      {
        id: 'o22-sl2-times-id',
        label: 'SL(2,ℤ) × id — one factor only',
        description:
          '⟨(u, id), (l, id)⟩ — SL(2,ℤ) driving the v₂ ruling, identity on the ' +
          'v₃ ruling. The orbit never leaves the ruling-B plane of the basepoint: ' +
          'limit set = the v₂ coordinate axis (a single grid line). Seeded by ' +
          'fallback — no element is P₁-proximal (doubled spectrum).',
        generators: [factorPair(SL2_U, SL2_ID), factorPair(SL2_L, SL2_ID)],
        seedFallbackWord: [0, 2],      // b·a ↔ (lu, id), hyperbolic in the moving factor
        seedStartVectors: [[0, 0, 0, 1]],   // the e₄ flag: pins the frozen v₃ to 0
      },
    ];
  }
  return cache;
}

export function exampleById(id: string): O22Example {
  const e = examples().find((x) => x.id === id);
  if (!e) throw new Error(`unknown o22 example '${id}'`);
  return e;
}
