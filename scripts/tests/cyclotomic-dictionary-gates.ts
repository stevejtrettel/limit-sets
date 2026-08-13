/**
 * Correctness gates for the Φₙ dictionary in core/polynomial.ts
 * (cyclotomicFactors / rotationsFromCyclotomic / formatCyclotomicFactors).
 *
 *   1. Known answers — rotationsFromCyclotomic([{n}]) fed through
 *      polynomialFromRotations reproduces the textbook coefficients of Φₙ
 *      exactly, for every n that appears in the atlases; a product case is
 *      checked against an independent integer convolution.
 *   2. Round trip — cyclotomicFactors ∘ rotationsFromCyclotomic is the
 *      identity on factor lists; unreduced / negative / integer rotation
 *      spellings land in the same factorization.
 *   3. Rejection — tuples that are NOT cyclotomic products throw: a lone
 *      root, a conjugate-closed but incomplete primitive set (1/5, 4/5),
 *      unequal multiplicities.
 *   4. Whole catalogs — every (α, β) of every hypergeometric atlas (degree ≤ 6,
 *      degree 7, O(5), BDSS Sp(6)) factors, and the factorization rebuilds the
 *      exact same integer polynomial as cyclotomicProduct on the raw tuple.
 *   5. Paper labels — the hand-typed `factors` strings on the eight appendix
 *      figures agree with the computed factorization of their atlas tuples.
 *
 *   node scripts/tests/cyclotomic-dictionary-gates.ts
 */
import {
  cyclotomicProduct,
  polynomialFromRotations,
  cyclotomicFactors,
  rotationsFromCyclotomic,
  formatCyclotomicFactors,
  type CyclotomicFactor,
} from '../../src/core/polynomial.ts';
import { CATALOG as LE6 } from '../../src/examples/hypergeometric/degree-le6.ts';
import { CATALOG as DEG7 } from '../../src/examples/hypergeometric/degree7.ts';
import { ROWS as O5_ROWS } from '../../src/examples/hypergeometric/degree5-orthogonal.ts';
import { ROWS as BDSS_ROWS } from '../../src/examples/hypergeometric/degree6-symplectic-bdss.ts';
import { FIGURES } from '../../src/examples/hypergeometric/paperAppendixFigures.ts';
import { CATALOG_EXAMPLES as O5_EXAMPLES } from '../../src/examples/hypergeometric/degree5-orthogonal.ts';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) { console.log(`  ✓ ${name}`); return; }
  failures++;
  console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
}

const eq = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((x, i) => x === b[i]);

const factorsEq = (a: readonly CyclotomicFactor[], b: readonly CyclotomicFactor[]): boolean =>
  a.length === b.length && a.every((f, i) => f.n === b[i].n && f.multiplicity === b[i].multiplicity);

const throws = (f: () => unknown): boolean => {
  try { f(); return false; } catch { return true; }
};

// ─── 1. Known answers ───────────────────────────────────────────────────────
console.log('Known Φₙ coefficients (exact):');

/** High-degree-first textbook coefficients, hand-checked. */
const KNOWN_PHI: Record<number, readonly number[]> = {
  1:  [1, -1],
  2:  [1, 1],
  3:  [1, 1, 1],
  4:  [1, 0, 1],
  5:  [1, 1, 1, 1, 1],
  6:  [1, -1, 1],
  7:  [1, 1, 1, 1, 1, 1, 1],
  8:  [1, 0, 0, 0, 1],
  9:  [1, 0, 0, 1, 0, 0, 1],
  10: [1, -1, 1, -1, 1],
  12: [1, 0, -1, 0, 1],
  14: [1, -1, 1, -1, 1, -1, 1],
  15: [1, -1, 0, 1, -1, 1, 0, -1, 1],
  18: [1, 0, 0, -1, 0, 0, 1],
  30: [1, 1, 0, -1, -1, -1, 0, 1, 1],
};

for (const [nStr, want] of Object.entries(KNOWN_PHI)) {
  const n = Number(nStr);
  const got = polynomialFromRotations(rotationsFromCyclotomic([{ n, multiplicity: 1 }]));
  check(`Φ${n}`, eq(got, want), `got [${got}]`);
}

// Product case, against an independent integer convolution of the singles.
const convolve = (a: readonly number[], b: readonly number[]): number[] => {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return out;
};
{
  const F: CyclotomicFactor[] = [{ n: 2, multiplicity: 1 }, { n: 3, multiplicity: 2 }];
  const got = polynomialFromRotations(rotationsFromCyclotomic(F));
  const want = convolve(convolve(KNOWN_PHI[2], KNOWN_PHI[3]), KNOWN_PHI[3]);
  check('Φ₂Φ₃² = convolution of the singles', eq(got, want), `got [${got}]`);
}

// ─── 2. Round trip + canonicalization ───────────────────────────────────────
console.log('Round trips:');

const ROUND_TRIPS: CyclotomicFactor[][] = [
  [{ n: 1, multiplicity: 5 }],
  [{ n: 1, multiplicity: 1 }, { n: 10, multiplicity: 1 }],
  [{ n: 2, multiplicity: 1 }, { n: 3, multiplicity: 2 }],
  [{ n: 2, multiplicity: 1 }, { n: 4, multiplicity: 1 }, { n: 6, multiplicity: 1 }],
  [{ n: 1, multiplicity: 2 }, { n: 12, multiplicity: 1 }, { n: 18, multiplicity: 1 }],
];
for (const F of ROUND_TRIPS) {
  const back = cyclotomicFactors(rotationsFromCyclotomic(F));
  check(formatCyclotomicFactors(F), factorsEq(back, F),
    `came back as ${formatCyclotomicFactors(back)}`);
}

check("unreduced / negative spellings: ('2/4', '-1/3', '1/3', '0', '3/3') = Φ₁²Φ₂Φ₃",
  factorsEq(cyclotomicFactors(['2/4', '-1/3', '1/3', '0', '3/3']),
    [{ n: 1, multiplicity: 2 }, { n: 2, multiplicity: 1 }, { n: 3, multiplicity: 1 }]));

check("format: Φ₁⁵Φ₂Φ₁₀ renders with sub/superscripts",
  formatCyclotomicFactors([
    { n: 1, multiplicity: 5 }, { n: 2, multiplicity: 1 }, { n: 10, multiplicity: 1 },
  ]) === 'Φ₁⁵Φ₂Φ₁₀');

// ─── 3. Rejection ───────────────────────────────────────────────────────────
console.log('Non-cyclotomic tuples throw:');

check('lone root (1/5)', throws(() => cyclotomicFactors(['1/5'])));
check('conjugate-closed but incomplete (1/5, 4/5)', throws(() => cyclotomicFactors(['1/5', '4/5'])));
check('unequal multiplicities (1/3, 1/3, 2/3)', throws(() => cyclotomicFactors(['1/3', '1/3', '2/3'])));

// ─── 4. Whole catalogs ──────────────────────────────────────────────────────
console.log('Every atlas tuple factors and rebuilds its exact polynomial:');

const TUPLES: { name: string; tuples: readonly (readonly string[])[] }[] = [
  { name: 'degree ≤ 6', tuples: LE6.rows.flatMap((r) => [r.alpha, r.beta]) },
  { name: 'degree 7', tuples: DEG7.rows.flatMap((r) => [r.alpha, r.beta]) },
  { name: 'O(5)', tuples: O5_ROWS.flatMap((r) => [r.alpha, r.beta]) },
  { name: 'BDSS Sp(6)', tuples: BDSS_ROWS.flatMap((r) => [r.alpha, r.beta]) },
];
for (const { name, tuples } of TUPLES) {
  let bad = '';
  for (const t of tuples) {
    try {
      const rebuilt = polynomialFromRotations(rotationsFromCyclotomic(cyclotomicFactors(t)));
      if (!eq(rebuilt, cyclotomicProduct(t))) { bad = `(${t}) rebuilds differently`; break; }
    } catch (e) {
      bad = `(${t}) — ${(e as Error).message}`;
      break;
    }
  }
  check(`${name} (${tuples.length} tuples)`, bad === '', bad);
}

// ─── 5. Paper labels ────────────────────────────────────────────────────────
console.log('Appendix figure labels match computed factorizations:');

/** The paper writes Φ₁ᵐ as (x−1)ᵐ; undo that to compare with our format. */
const paperToPhi = (s: string): string => s
  .replace(/\(x−1\)([⁰¹²³⁴⁵⁶⁷⁸⁹]*)/g, 'Φ₁$1')
  .replace(/[()\s]/g, '');
for (const fig of FIGURES) {
  const ex = O5_EXAMPLES.find((e) => e.id === fig.from)!;
  const got =
    `${formatCyclotomicFactors(cyclotomicFactors(ex.alpha))},` +
    `${formatCyclotomicFactors(cyclotomicFactors(ex.beta))}`;
  const want = paperToPhi(fig.factors);
  check(`${fig.label} ${fig.factors}`, got === want, `computed ${got}`);
}

// ────────────────────────────────────────────────────────────────────────────
if (failures > 0) {
  console.error(`\n${failures} gate(s) FAILED`);
  process.exit(1);
}
console.log('\nAll cyclotomic-dictionary gates passed.');
