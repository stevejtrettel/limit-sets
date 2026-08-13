/**
 * Rotation numbers → integer polynomials (the hypergeometric construction).
 *
 * A hypergeometric monodromy group is specified by a tuple of rotation numbers
 *   α = (α₁,…,αₙ) ∈ (ℚ/ℤ)ⁿ,
 * and a generator is the companion matrix of
 *   f(x) = ∏ⱼ (x − e^{2πi αⱼ}).
 * When the multiset of rotation numbers is closed under negation mod 1 (roots in
 * conjugate pairs e^{±2πiθ}, plus the fixed points 0 ↦ (x−1) and ½ ↦ (x+1)),
 * f is a *real* polynomial with *integer* coefficients. This module builds that
 * integer coefficient list.
 *
 * The only floating-point step is the complex product; the result is snapped to
 * integers with `snapToInt`, which THROWS if any coefficient is not within
 * `INT_EPS` of an integer — so a malformed tuple (a lone non-conjugate root)
 * cannot pass silently. Output is high-degree-first: `coeffs[i]` is the
 * coefficient of x^{n−i}, with `coeffs[0] = 1`.
 *
 * Pure ability — no example data. Relocated from the old sp6/hypergeometric.ts
 * (which `o5` also reached into); both hypergeometric catalogs now share it here.
 */

/** A rotation number in ℚ/ℤ: the fraction num/den (any integers, den ≠ 0). */
export interface Rotation {
  num: number;
  den: number;
}

const INT_EPS = 1e-6;

/**
 * Parse a rotation number written as a compact string: "0", "1/2", "5/12",
 * or a bare integer. Whitespace tolerated. The raw fraction is preserved
 * (only its angle matters downstream).
 */
export function parseRotation(s: string): Rotation {
  const t = s.trim();
  const slash = t.indexOf('/');
  if (slash === -1) {
    const num = Number(t);
    if (!Number.isInteger(num)) throw new Error(`rotation "${s}" is not an integer or p/q`);
    return { num, den: 1 };
  }
  const num = Number(t.slice(0, slash).trim());
  const den = Number(t.slice(slash + 1).trim());
  if (!Number.isInteger(num) || !Number.isInteger(den) || den === 0) {
    throw new Error(`rotation "${s}" is not a valid p/q`);
  }
  return { num, den };
}

/** Convenience: parse a whole tuple, accepting strings or already-parsed Rotations. */
export function parseRotations(rs: readonly (string | Rotation)[]): Rotation[] {
  return rs.map((r) => (typeof r === 'string' ? parseRotation(r) : r));
}

/** Snap a float to the nearest integer; throw if it is not within INT_EPS. */
function snapToInt(x: number, where: string): number {
  const r = Math.round(x);
  if (Math.abs(x - r) > INT_EPS) {
    throw new Error(`non-integer coefficient ${x} (${where}); rotation tuple is not conjugate-closed`);
  }
  return r;
}

/**
 * Build the integer coefficient list of ∏ⱼ (x − e^{2πi rⱼ}) from the rotation
 * tuple `rots`. Returns length-(n+1) high-degree-first coefficients with leading
 * coefficient 1. Throws if the product is not an integer polynomial.
 */
export function polynomialFromRotations(rots: readonly Rotation[]): number[] {
  // Multiply out with complex coefficients, then snap to integers.
  // coeffs[k] holds the complex coefficient of x^k as [re, im]; start from 1.
  let re = [1];
  let im = [0];
  for (const { num, den } of rots) {
    const theta = (2 * Math.PI * num) / den;
    const rRe = Math.cos(theta);
    const rIm = Math.sin(theta);
    // Multiply current polynomial by (x − root): new[k] = old[k−1] − root·old[k].
    const nRe = new Array<number>(re.length + 1).fill(0);
    const nIm = new Array<number>(im.length + 1).fill(0);
    for (let k = 0; k < re.length; k++) {
      nRe[k + 1] += re[k];
      nIm[k + 1] += im[k];
      nRe[k] -= rRe * re[k] - rIm * im[k];
      nIm[k] -= rRe * im[k] + rIm * re[k];
    }
    re = nRe;
    im = nIm;
  }

  const n = rots.length;
  const coeffs = new Array<number>(n + 1);
  for (let k = 0; k <= n; k++) {
    if (Math.abs(im[k]) > INT_EPS) {
      throw new Error(`non-real coefficient at x^${k} (im=${im[k]}); rotation tuple is not conjugate-closed`);
    }
    coeffs[n - k] = snapToInt(re[k], `x^${k}`); // high-degree-first
  }
  return coeffs;
}

/** Integer coefficient list of ∏(x − e^{2πi rⱼ}) directly from rotation strings
 *  (the hypergeometric polynomial). High-degree-first, leading coefficient 1. */
export function cyclotomicProduct(rots: readonly (string | Rotation)[]): number[] {
  return polynomialFromRotations(parseRotations(rots));
}

/** @deprecated Old name for {@link cyclotomicProduct}; kept for the
 *  sp6/hypergeometric.ts compatibility shim during the refactor. */
export const polynomialFromRotationStrings = cyclotomicProduct;

// ─── The Φₙ dictionary ──────────────────────────────────────────────────────
//
// A rotation tuple with integer product polynomial is exactly a product of
// cyclotomic polynomials (Kronecker: a monic integer polynomial whose roots
// all lie on the unit circle is a product of Φₙ's). The dictionary is
//   Φₙ  ↔  the primitive fractions { k/n : 0 ≤ k < n, gcd(k, n) = 1 },
// so Φ₁ ↔ (0), Φ₂ ↔ (1/2), Φ₄ ↔ (1/4, 3/4), Φ₆ ↔ (1/6, 5/6), …
// Both directions below; each is the other's exact inverse.

/** The factor Φₙ^multiplicity of a cyclotomic product. */
export interface CyclotomicFactor {
  n: number;
  multiplicity: number;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Reduce a rotation mod 1 to canonical form: den ≥ 1, 0 ≤ num < den, coprime. */
function reduceRotation({ num, den }: Rotation): Rotation {
  if (den < 0) { num = -num; den = -den; }
  num = ((num % den) + den) % den;
  const g = gcd(num, den) || den; // num = 0 ⇒ g = den ⇒ 0/1
  return { num: num / g, den: den / g };
}

/**
 * Φₙ's half of the dictionary: the rotation tuple of ∏ᵢ Φ_{nᵢ}^{mᵢ} — for each
 * factor, `multiplicity` copies of every primitive fraction k/n. Feeding the
 * result to {@link polynomialFromRotations} yields the integer coefficients of
 * the product (see the gate test for exact known-answer checks).
 */
export function rotationsFromCyclotomic(factors: readonly CyclotomicFactor[]): Rotation[] {
  const rots: Rotation[] = [];
  for (const { n, multiplicity } of factors) {
    if (!Number.isInteger(n) || n < 1) throw new Error(`Φ_${n}: n must be a positive integer`);
    if (!Number.isInteger(multiplicity) || multiplicity < 1) {
      throw new Error(`Φ_${n}^${multiplicity}: multiplicity must be a positive integer`);
    }
    for (let k = 0; k < n; k++) {
      if (gcd(k, n) !== 1) continue; // note gcd(0,1)=1, so Φ₁ contributes 0/1
      for (let m = 0; m < multiplicity; m++) rots.push({ num: k, den: n });
    }
  }
  return rots;
}

/**
 * The inverse dictionary: factor a rotation tuple as ∏ Φₙ^m, sorted by n.
 * Each rotation is reduced mod 1 to k/n in lowest terms and bucketed by n; the
 * bucket for n must then be m ≥ 1 full copies of the primitive set. THROWS if
 * it is not — a tuple that survives {@link polynomialFromRotations} but fails
 * here (e.g. (1/5, 4/5)) has an integer-coefficient obstruction and is not a
 * cyclotomic product at all.
 */
export function cyclotomicFactors(rots: readonly (string | Rotation)[]): CyclotomicFactor[] {
  // counts[n][k] = multiplicity of the reduced rotation k/n.
  const counts = new Map<number, Map<number, number>>();
  for (const r of parseRotations(rots)) {
    const { num, den } = reduceRotation(r);
    const bucket = counts.get(den) ?? new Map<number, number>();
    bucket.set(num, (bucket.get(num) ?? 0) + 1);
    counts.set(den, bucket);
  }

  const factors: CyclotomicFactor[] = [];
  for (const n of [...counts.keys()].sort((a, b) => a - b)) {
    const bucket = counts.get(n)!;
    // Every primitive k/n must appear, all with one shared multiplicity.
    const multiplicity = bucket.values().next().value!;
    for (let k = 0; k < n; k++) {
      if (gcd(k, n) !== 1) continue;
      if ((bucket.get(k) ?? 0) !== multiplicity) {
        throw new Error(
          `rotation tuple is not a cyclotomic product: the denominator-${n} rotations ` +
          `are not a uniform union of copies of the primitive set { k/${n} : gcd(k,${n})=1 }`,
        );
      }
    }
    factors.push({ n, multiplicity });
  }
  return factors;
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const digits = (x: number, glyphs: string): string =>
  String(x).split('').map((d) => glyphs[Number(d)]).join('');

/** Display form 'Φ₂Φ₃²' (multiplicity 1 unmarked). Φ₁ is written Φ₁, not (x−1). */
export function formatCyclotomicFactors(factors: readonly CyclotomicFactor[]): string {
  return factors
    .map(({ n, multiplicity }) =>
      `Φ${digits(n, SUB)}${multiplicity === 1 ? '' : digits(multiplicity, SUP)}`)
    .join('');
}
