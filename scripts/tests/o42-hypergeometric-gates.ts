/**
 * Correctness gates for the hypergeometric → O(4,2) bridge
 * (src/examples/o42/fromHypergeometric.ts).
 *
 * Pinned:
 *   1. THE FORM, ALL 154 GROUPS — every 'd6-o42' atlas pair yields a unique
 *      exact symmetric invariant form of signature (4, 2) (after the bridge's
 *      sign normalization), and the ORIGINAL integer companion pair preserves
 *      it to ≤1e-12 in floats.
 *   2. THE CONGRUENCE, ALL 154 — PᵀQ_O42P = Q′ ≤1e-9; the conjugated pair
 *      lies in O(Q_O42) ≤1e-9; conjugation preserves traces (spectra) ≤1e-8;
 *      T′ = B′·A′⁻¹ is an involution ≤1e-7 (the hypergeometric recipe's
 *      free-product precondition, re-verified in the NEW basis).
 *   3. SEED + ORBIT, SAMPLED — for a handful of groups, the free-product walk
 *      {T, B} seeds from a certified P₂-proximal word (spectrum from the
 *      vector action's char poly), the attracting 2-plane is isotropic
 *      ≤1e-9, and the depth-6 orbit stays on Iso₂ ≤1e-8 with chart points
 *      landing in the affine cell.
 *
 * Run:  node scripts/tests/o42-hypergeometric-gates.ts
 */

import {
  hypergeometricO42Examples, buildHypergeometricO42,
} from '../../src/examples/o42/fromHypergeometric.ts';
import { Q_O42 } from '../../src/examples/o42/handwritten.ts';
import { o42ActionsFromAlphabet, seedO42 } from '../../src/examples/o42/recipe.ts';
import { makeIsotropicCoords, isotropyResidual, STATE_DIM } from '../../src/examples/o42/isotropicChart.ts';
import {
  hypergeometricMatrices, companionPairAlphabet, WALK_LABELS, WALK_FALLBACK,
} from '../../src/examples/hypergeometric/recipe.ts';
import { formSignature, formResidual } from '../../src/core/forms.ts';
import { wordEigenvalues } from '../../src/core/seed.ts';
import { complexAbs } from '../../src/core/linalg.ts';
import { generateOrbit } from '../../src/core/orbit.ts';
import {
  type Mat, matMul, matInverse, matTranspose, matSub, matTrace, identity,
} from '../../src/core/matrix.ts';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  — ${detail}` : ''}`);
  if (!ok) failures++;
}
const maxAbs = (M: Mat): number => M.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

// ─── 1 + 2. Form and congruence, every group in the table ───────────────────

console.log('\n[1+2] exact invariant form + congruence into O(Q_O42), all 154 groups');
{
  const examples = hypergeometricO42Examples();
  check('table has 154 rows', examples.length === 154, `${examples.length}`);

  let worstSig = '';
  let worstOrig = 0, worstCongr = 0, worstConj = 0, worstTrace = 0, worstInv = 0;
  for (const e of examples) {
    const g = buildHypergeometricO42(e.id);
    const sig = formSignature(g.Qprime);
    if (!(sig.pos === 4 && sig.neg === 2 && sig.zero === 0)) worstSig = `${e.id}: (${sig.pos}, ${sig.neg}, ${sig.zero})`;

    // The ORIGINAL companion pair preserves Q′ (floats of an exact statement).
    const { A, B } = hypergeometricMatrices(e.alpha, e.beta);
    worstOrig = Math.max(worstOrig, formResidual(A, g.Qprime), formResidual(B, g.Qprime));

    // PᵀQP = Q′; conjugated pair ∈ O(Q_O42); traces (spectra) unchanged.
    const PtQP = matMul(matTranspose(g.P), matMul(Q_O42, g.P));
    worstCongr = Math.max(worstCongr, maxAbs(matSub(PtQP, g.Qprime)));
    worstConj = Math.max(worstConj, formResidual(g.A, Q_O42), formResidual(g.B, Q_O42));
    worstTrace = Math.max(worstTrace,
      Math.abs(matTrace(g.A) - matTrace(A)), Math.abs(matTrace(g.B) - matTrace(B)));

    // T′ = B′·A′⁻¹ is still an involution — the free-product walk survives.
    const T = matMul(g.B, matInverse(g.A));
    worstInv = Math.max(worstInv, maxAbs(matSub(matMul(T, T), identity(6))));
  }
  check('every Q′ has signature (4, 2)', worstSig === '', worstSig);
  check('companion pair preserves its Q′ ≤ 1e-12', worstOrig <= 1e-12, `worst ${worstOrig.toExponential(2)}`);
  check('PᵀQ_O42P = Q′ ≤ 1e-9', worstCongr <= 1e-9, `worst ${worstCongr.toExponential(2)}`);
  check('conjugated pair ∈ O(Q_O42) ≤ 1e-9', worstConj <= 1e-9, `worst ${worstConj.toExponential(2)}`);
  check('conjugation preserves traces ≤ 1e-8', worstTrace <= 1e-8, `worst ${worstTrace.toExponential(2)}`);
  check('T′ = B′A′⁻¹ involution ≤ 1e-7', worstInv <= 1e-7, `worst ${worstInv.toExponential(2)}`);
}

// ─── 3. Seed + orbit on sampled groups ──────────────────────────────────────

const SAMPLE = ['d6-o42-1', 'd6-o42-40', 'd6-o42-154'];

console.log(`\n[3] free-product walk: seed + depth-6 orbit (${SAMPLE.join(', ')})`);
for (const id of SAMPLE) {
  const g = buildHypergeometricO42(id);
  const actions = o42ActionsFromAlphabet(companionPairAlphabet(g.A, g.B, 'free-product'));
  const seed = seedO42(actions, {
    labels: WALK_LABELS['free-product'],
    fallbackWord: WALK_FALLBACK['free-product'],
  });
  check(`${id}: certified P₂-proximal word found`, !seed.fallback, `γ = ${seed.name}`);
  const m = wordEigenvalues(actions.vecAction, seed.word).map(complexAbs);
  check(`${id}: |λ₂| > |λ₃|`, m[1] > m[2] * (1 + 1e-6),
    `|λ₂| = ${m[1].toFixed(4)}, |λ₃| = ${m[2].toFixed(4)}`);
  check(`${id}: subspace iteration converged`, seed.drift <= 1e-8,
    `drift ${seed.drift.toExponential(2)}`);
  check(`${id}: seed plane isotropic ≤ 1e-9`, isotropyResidual(seed.basepoint) <= 1e-9,
    `‖XᵀQX‖ ${isotropyResidual(seed.basepoint).toExponential(2)}`);

  const orbit = generateOrbit(actions.planeAction, seed.basepoint, 6);
  let worst = 0, finite = true;
  for (let i = 0; i < orbit.count; i++) {
    worst = Math.max(worst, isotropyResidual(orbit.vecs, i * STATE_DIM));
  }
  for (let i = 0; i < orbit.count * STATE_DIM; i++) {
    if (!Number.isFinite(orbit.vecs[i])) finite = false;
  }
  const coordsOf = makeIsotropicCoords();
  const out = new Float64Array(5);
  let inChart = 0;
  for (let i = 0; i < orbit.count; i++) {
    if (coordsOf(orbit.vecs, i * STATE_DIM, out, 0)) inChart++;
  }
  check(`${id}: ${orbit.count} orbit states finite`, finite);
  check(`${id}: orbit stays on Iso₂ ≤ 1e-8`, worst <= 1e-8, `worst ${worst.toExponential(2)}`);
  check(`${id}: chart sees the orbit`, inChart > orbit.count / 2,
    `${inChart}/${orbit.count} in chart`);
}

console.log(`\n${failures === 0 ? 'all gates passed' : `${failures} gate(s) FAILED`}`);
if (failures > 0) process.exit(1);
