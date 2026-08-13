/**
 * Correctness gates for the O(4,2) isotropic-Grassmannian family and the
 * generic Gr(k, n) machinery under it.
 *
 * Pinned:
 *   1. THE FORM — Q has signature (4, 2) and Q² = I; the unipotent N(…) and its
 *      transpose lie in O(Q) exactly (integers/halves, ≤1e-12).
 *   2. THE CHART — the plane N·span(e₅, e₆), chart-normalized (X·B⁻¹) and read
 *      through the five isotropic coordinates, equals Max's closed form
 *      (−n₂₃, n₁₃, −n₂₄, n₁₄, n₁₅ − ½(n₁₃n₂₃ + n₁₄n₂₄))  [notebook Out[1988]]
 *      — the independent reference for the whole chart pipeline, on integer AND
 *      irrational parameters, before and after Stiefel normalization (the
 *      chart is a function of the PLANE, not the frame).
 *   3. THE ENGINE — makePlaneAction ≡ the vector action applied per column
 *      (random word, ≤1e-12); its normalize leaves columns orthonormal and the
 *      spanned plane unchanged (projector distance ≤1e-12).
 *   4. ISOTROPY IS DYNAMICAL — the seeded orbit stays isotropic to depth 8
 *      (max ‖XᵀQX‖ ≤ 1e-9): the seed lies on Iso₂ and O(Q) preserves it. And
 *      the five chart coordinates DETERMINE the plane: on chart-normalized
 *      orbit planes the dependent entries are the isotropy quadratics
 *      M₂₁ = −½(M₃₁²+M₄₁²), M₁₂ = ½(M₃₂²+M₄₂²), M₂₂ = M₁₁ − M₃₁M₃₂ − M₄₁M₄₂
 *      — an independent justification of the coordinate choice, not a
 *      citation of the notebook's derivation.
 *   5. THE SEED — the found word is certified P₂-proximal (|λ₂| > |λ₃| from the
 *      char-poly spectrum, with |λ₂| > 1 as O(4,2)'s reciprocal pairing
 *      forces); the iterated plane is γ-invariant (projector distance ≤1e-8)
 *      and isotropic.
 *   6. CONGRUENCE — conjugateToForm carries O(diag(1,1,1,1,−1,−1)) generators
 *      (a rotation and a boost) into O(Q) with residual ≤1e-9, and
 *      PᵀQP = Q′ ≤1e-9.
 *
 * Run:  node scripts/tests/o42-gates.ts
 */

import {
  Q_O42, unipotentGen, expectedChartOfUnipotent, DEMO_PARAMS, type UnipotentParams,
} from '../../src/examples/o42/handwritten.ts';
import { o42Actions, seedO42 } from '../../src/examples/o42/recipe.ts';
import {
  makeIsotropicCoords, isotropyResidual, STATE_DIM, CHART_DENOM_ROWS,
} from '../../src/examples/o42/isotropicChart.ts';
import {
  planeFromVectors, orthonormalizeColumns, computeProximalPlane, makePlaneChartNormalizer,
} from '../../src/core/grassmannian.ts';
import { wordEigenvalues } from '../../src/core/seed.ts';
import { complexAbs } from '../../src/core/linalg.ts';
import { generateOrbit } from '../../src/core/orbit.ts';
import { type Mat, mat, matMul, matTranspose, matSub, identity } from '../../src/core/matrix.ts';
import { formSignature, formResidual, conjugateToForm } from '../../src/core/forms.ts';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  — ${detail}` : ''}`);
  if (!ok) failures++;
}
const maxAbs = (M: Mat): number => M.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

/** The notebook's unipotent pair a = N(1,3,1,2,0), b = aᵀ — the gates' fixed
 *  engine-reference group (handwritten closed forms pin its chart). */
const demoA = unipotentGen(DEMO_PARAMS);
const DEMO_GENERATORS: readonly Mat[] = [demoA, matTranspose(demoA)];

// ─── 1. The form ─────────────────────────────────────────────────────────────

console.log('\n[1] the form Q');
{
  const sig = formSignature(Q_O42);
  check('signature (4, 2)', sig.pos === 4 && sig.neg === 2 && sig.zero === 0,
    `(${sig.pos}, ${sig.neg}, ${sig.zero})`);
  check('Q² = I', maxAbs(matSub(matMul(Q_O42, Q_O42), identity(6))) === 0);
  check('N(1,3,1,2,0) ∈ O(Q)', formResidual(demoA, Q_O42) <= 1e-12,
    `residual ${formResidual(demoA, Q_O42).toExponential(2)}`);
  check('N(1,3,1,2,0)ᵀ ∈ O(Q)', formResidual(matTranspose(demoA), Q_O42) <= 1e-12);
}

// ─── 2. The chart vs the notebook's closed form ─────────────────────────────

console.log('\n[2] isotropic chart round-trip (independent reference)');
{
  const coordsOf = makeIsotropicCoords();
  const cases: UnipotentParams[] = [
    { n13: 1, n14: 3, n23: 1, n24: 2, n15: 0 },
    { n13: Math.SQRT2, n14: -0.25, n23: Math.PI / 7, n24: 2.5, n15: -1.75 },
  ];
  for (const p of cases) {
    const g = unipotentGen(p);
    // Columns of the plane N·span(e₅, e₆) = columns 5, 6 of N.
    const col = (j: number): number[] => Array.from({ length: 6 }, (_, r) => g[r * 6 + j]);
    const state = planeFromVectors([col(4), col(5)]);
    const expected = expectedChartOfUnipotent(p);
    const got = new Float64Array(5);
    const okRaw = coordsOf(state, 0, got, 0);
    let devRaw = 0;
    for (let i = 0; i < 5; i++) devRaw = Math.max(devRaw, Math.abs(got[i] - expected[i]));
    // Same plane, different frame: Stiefel-normalize (and swap columns) first.
    const swapped = planeFromVectors([col(5), col(4)]);
    orthonormalizeColumns(swapped, 0, 6, 2);
    const got2 = new Float64Array(5);
    const okOrth = coordsOf(swapped, 0, got2, 0);
    let devOrth = 0;
    for (let i = 0; i < 5; i++) devOrth = Math.max(devOrth, Math.abs(got2[i] - expected[i]));
    const tag = `(${p.n13}, ${p.n14}, ${p.n23}, ${p.n24}, ${p.n15})`;
    check(`raw frame       ${tag}`, okRaw && devRaw <= 1e-12, `dev ${devRaw.toExponential(2)}`);
    check(`orthonormalized ${tag}`, okOrth && devOrth <= 1e-12, `dev ${devOrth.toExponential(2)}`);
    check(`isotropic       ${tag}`, isotropyResidual(state) <= 1e-12,
      `‖XᵀQX‖ ${isotropyResidual(state).toExponential(2)}`);
  }
}

// ─── 3. Plane action ≡ per-column vector action ─────────────────────────────

console.log('\n[3] plane action engine');
{
  const { vecAction, planeAction } = o42Actions(DEMO_GENERATORS);
  check('planeAction: n = 6, k = 2, stateDim = 12',
    planeAction.n === 6 && planeAction.k === 2 && planeAction.stateDim === STATE_DIM);

  const word = [0, 2, 1, 2, 0, 3, 2, 0];   // arbitrary non-backtracking codes
  const v0 = [0.3, -1.2, 0.7, 0.05, 2.1, -0.4];
  const v1 = [1.1, 0.6, -0.9, 1.4, -0.2, 0.8];
  const plane = planeFromVectors([v0, v1]);
  for (const g of word) planeAction.apply(g, plane, 0, plane, 0);   // no normalize
  const cols = [new Float64Array(v0), new Float64Array(v1)];
  for (const c of cols) for (const g of word) vecAction.apply(g, c, 0, c, 0);
  let dev = 0;
  for (let c = 0; c < 2; c++) {
    for (let r = 0; r < 6; r++) dev = Math.max(dev, Math.abs(plane[c * 6 + r] - cols[c][r]));
  }
  check('word on plane ≡ word per column', dev <= 1e-12 * maxAbs(plane), `rel dev ${dev.toExponential(2)}`);

  // Orthonormality on the word-collapsed frame — the honest hard case: the
  // columns have converged toward the dominant direction, so Gram–Schmidt
  // legitimately loses a few digits to cancellation. 1e-10 is the realistic
  // bar (a fresh frame reaches ~1e-16, checked next). Note this exercises the
  // GENERIC Stiefel normalize, not the o42 action's (which composes the
  // isotropy Newton step and is only meant for frames near Iso₂ — gates 4/5).
  orthonormalizeColumns(plane, 0, 6, 2);
  const orthoDev = (X: Float64Array): number => {
    let dev = 0;
    for (let a = 0; a < 2; a++) {
      for (let b = 0; b < 2; b++) {
        let dot = 0;
        for (let r = 0; r < 6; r++) dot += X[a * 6 + r] * X[b * 6 + r];
        dev = Math.max(dev, Math.abs(dot - (a === b ? 1 : 0)));
      }
    }
    return dev;
  };
  check('normalize → orthonormal columns (collapsed frame)', orthoDev(plane) <= 1e-10,
    `dev ${orthoDev(plane).toExponential(2)}`);

  // Span preservation on a well-conditioned frame: each original spanning
  // vector must lie in the span of the normalized frame (relative residual).
  const fresh = planeFromVectors([v0, v1]);
  orthonormalizeColumns(fresh, 0, 6, 2);
  check('normalize → orthonormal columns (fresh frame)', orthoDev(fresh) <= 1e-14,
    `dev ${orthoDev(fresh).toExponential(2)}`);
  let spanDev = 0;
  for (const v of [v0, v1]) {
    let norm2 = 0, res2 = 0;
    for (let r = 0; r < 6; r++) norm2 += v[r] * v[r];
    for (let r = 0; r < 6; r++) {
      let proj = 0;
      for (let a = 0; a < 2; a++) {
        let dot = 0;
        for (let s = 0; s < 6; s++) dot += fresh[a * 6 + s] * v[s];
        proj += fresh[a * 6 + r] * dot;
      }
      const d = v[r] - proj;
      res2 += d * d;
    }
    spanDev = Math.max(spanDev, Math.sqrt(res2 / norm2));
  }
  check('normalize preserves the span', spanDev <= 1e-12, `rel residual ${spanDev.toExponential(2)}`);
}

// ─── 4 + 5. Seed and orbit ──────────────────────────────────────────────────

console.log('\n[4] seed (P₂-proximal word → attracting isotropic 2-plane)');
const actions = o42Actions(DEMO_GENERATORS);
const seed = seedO42(actions);
{
  check('a certified word was found (no fallback)', !seed.fallback, `γ = ${seed.name}`);
  const eigs = wordEigenvalues(actions.vecAction, seed.word);
  const m = eigs.map(complexAbs);
  check('|λ₂| > 1 (forced by reciprocal pairing)', m[1] > 1, `|λ₂| = ${m[1].toFixed(4)}`);
  check('|λ₂| > |λ₃| (P₂-proximal)', m[1] > m[2] * (1 + 1e-6),
    `|λ₂| = ${m[1].toFixed(4)}, |λ₃| = ${m[2].toFixed(4)}`);
  check('subspace iteration converged', seed.drift <= 1e-8, `drift ${seed.drift.toExponential(2)}`);
  check('seed plane is isotropic', isotropyResidual(seed.basepoint) <= 1e-9,
    `‖XᵀQX‖ ${isotropyResidual(seed.basepoint).toExponential(2)}`);
  const again = computeProximalPlane(actions.planeAction, seed.word, 1);
  void again; // one-step diagnostic exercised; invariance is `drift` above
}

console.log('\n[5] orbit stays on Iso₂ (depth 8)');
{
  const orbit = generateOrbit(actions.planeAction, seed.basepoint, 8);
  let worst = 0;
  for (let i = 0; i < orbit.count; i++) {
    worst = Math.max(worst, isotropyResidual(orbit.vecs, i * STATE_DIM));
  }
  let finite = true;
  for (let i = 0; i < orbit.count * STATE_DIM; i++) {
    if (!Number.isFinite(orbit.vecs[i])) finite = false;
  }
  check(`${orbit.count} states finite`, finite);
  check('max ‖XᵀQX‖ ≤ 1e-9', worst <= 1e-9, `worst ${worst.toExponential(2)}`);

  // The five chart coordinates DETERMINE the plane — independent of the
  // notebook. With bottom rows = I₂, MᵀQM = 0 is three equations that solve
  // for the remaining entries:
  //   M₂₁ = −½(M₃₁² + M₄₁²),  M₁₂ = ½(M₃₂² + M₄₂²),
  //   M₂₂ = M₁₁ − M₃₁M₃₂ − M₄₁M₄₂.
  // Verified on the actual orbit planes (chart-normalized), so the coordinate
  // choice is checked fact, not a citation of Max's derivation.
  const toChart = makePlaneChartNormalizer(6, 2, CHART_DENOM_ROWS);
  const M = new Float64Array(STATE_DIM);
  let depDev = 0, tested = 0;
  for (let i = 0; i < orbit.count; i += 97) {
    if (!toChart(orbit.vecs, i * STATE_DIM, M, 0)) continue;
    tested++;
    // Column-stacked: M(r, c) at c·6 + r (0-based).
    const m11 = M[0], m21 = M[1], m31 = M[2], m41 = M[3];
    const m12 = M[6], m22 = M[7], m32 = M[8], m42 = M[9];
    const scale = 1 + m31 * m31 + m41 * m41 + m32 * m32 + m42 * m42 + Math.abs(m11);
    depDev = Math.max(depDev,
      Math.abs(m21 + 0.5 * (m31 * m31 + m41 * m41)) / scale,
      Math.abs(m12 - 0.5 * (m32 * m32 + m42 * m42)) / scale,
      Math.abs(m22 - (m11 - m31 * m32 - m41 * m42)) / scale);
  }
  check(`dependent entries are the isotropy quadratics (${tested} planes)`,
    tested > 100 && depDev <= 1e-10, `rel dev ${depDev.toExponential(2)}`);
}

// ─── 6. Congruence into O(Q) ────────────────────────────────────────────────

console.log('\n[6] conjugating O(Q′) → O(Q), Q′ = diag(1,1,1,1,−1,−1)');
{
  const Qp = mat([
    [1, 0, 0, 0, 0, 0],
    [0, 1, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 0],
    [0, 0, 0, 1, 0, 0],
    [0, 0, 0, 0, -1, 0],
    [0, 0, 0, 0, 0, -1],
  ]);
  const th = 0.7, c = Math.cos(th), s = Math.sin(th);
  const rot = mat([          // rotation in the (e₁, e₂) plane — compact part
    [c, -s, 0, 0, 0, 0],
    [s, c, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 0],
    [0, 0, 0, 1, 0, 0],
    [0, 0, 0, 0, 1, 0],
    [0, 0, 0, 0, 0, 1],
  ]);
  const t = 0.9, ch = Math.cosh(t), sh = Math.sinh(t);
  const boost = mat([        // boost mixing e₄ (+) with e₅ (−) — split part
    [1, 0, 0, 0, 0, 0],
    [0, 1, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 0],
    [0, 0, 0, ch, sh, 0],
    [0, 0, 0, sh, ch, 0],
    [0, 0, 0, 0, 0, 1],
  ]);
  const { P, gens } = conjugateToForm([rot, boost], Qp, Q_O42);
  const PtQP = matMul(matTranspose(P), matMul(Q_O42, P));
  const devP = maxAbs(matSub(PtQP, Qp));
  check('PᵀQP = Q′', devP <= 1e-9, `dev ${devP.toExponential(2)}`);
  const devG = Math.max(...gens.map((g) => formResidual(g, Q_O42)));
  check('conjugated generators ∈ O(Q)', devG <= 1e-9, `max residual ${devG.toExponential(2)}`);
}

console.log(`\n${failures === 0 ? 'all gates passed' : `${failures} gate(s) FAILED`}`);
if (failures > 0) process.exit(1);
