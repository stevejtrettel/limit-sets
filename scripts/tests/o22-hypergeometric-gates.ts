/**
 * Correctness gates for the hypergeometric → O(2,2) bridge
 * (src/examples/o22/fromHypergeometric.ts) — all 15 groups of the 'd4-o22'
 * atlas table, end to end:
 *
 *   1. FORM + CONGRUENCE — every pair yields a unique exact symmetric
 *      invariant form of signature (2, 2); the ORIGINAL integer companion
 *      pair preserves it ≤1e-12; Pᵀ·Q·P = Q′ ≤1e-9; the conjugated pair
 *      lies in O(Q) ≤1e-9 with traces (spectra) preserved ≤1e-8; and
 *      T = B·A⁻¹ is an involution in the new basis ≤1e-7.
 *   2. FACTORIZATION — every alphabet matrix (T, B, B⁻¹) un-folds through
 *      `factorRulingElement` (residual ≤1e-8), and the swap flag equals
 *      det g < 0, the independent determinant characterization of the
 *      ruling-swapping components of O(2,2). Reports how many groups have a
 *      ruling-swapping T (the det A ≠ det B phenomenon).
 *   3. SEED + ORBIT — `seedRulingCircles` succeeds (preferring the atlas
 *      fallback word T·B), and each seed's depth-5 circle orbit agrees
 *      node-by-node with the raw 4×4 frame walk classified by the OLD
 *      Plücker patterns (handwritten's classifyRulingPlane) ≤1e-8.
 *
 * Run:  node scripts/tests/o22-hypergeometric-gates.ts
 */

import {
  hypergeometricO22Examples, buildHypergeometricO22, resolveO22Example,
} from '../../src/examples/o22/fromHypergeometric.ts';
import { formO22, classifyRulingPlane } from '../../src/examples/o22/handwritten.ts';
import {
  planeFrame, factorRulingElement, makeRulingCircleAction, seedRulingCircles,
  familyOfTag,
} from '../../src/examples/o22/rulings.ts';
import { hypergeometricMatrices } from '../../src/examples/hypergeometric/recipe.ts';
import { formSignature, formResidual } from '../../src/core/forms.ts';
import {
  type Mat, matMul, matInverse, matTranspose, matTrace, matDet, identity, matSub,
} from '../../src/core/matrix.ts';
import type { GroupAction } from '../../src/core/group.ts';
import { generateOrbit } from '../../src/core/orbit.ts';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  — ${detail}` : ''}`);
  if (!ok) failures++;
}
const maxAbs = (M: Mat): number => M.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

const Q = formO22();

// ─── [1] form + congruence, every group ─────────────────────────────────────

console.log('\n[1] exact invariant form + congruence into O(Q), all d4-o22 groups');
{
  const ex = hypergeometricO22Examples();
  check('table has 15 rows', ex.length === 15, `${ex.length}`);

  let worstSig = '';
  let worstOrig = 0, worstCongr = 0, worstConj = 0, worstTrace = 0, worstInv = 0;
  for (const e of ex) {
    const g = buildHypergeometricO22(e.id);
    const sig = formSignature(g.Qprime);
    if (!(sig.pos === 2 && sig.neg === 2 && sig.zero === 0)) {
      worstSig = `${e.id}: (${sig.pos}, ${sig.neg}, ${sig.zero})`;
    }
    const { A: A0, B: B0 } = hypergeometricMatrices(e.alpha, e.beta);
    worstOrig = Math.max(worstOrig, formResidual(A0, g.Qprime), formResidual(B0, g.Qprime));
    worstCongr = Math.max(worstCongr,
      maxAbs(matSub(matMul(matTranspose(g.P), matMul(Q, g.P)), g.Qprime)));
    worstConj = Math.max(worstConj, formResidual(g.A, Q), formResidual(g.B, Q));
    worstTrace = Math.max(worstTrace,
      Math.abs(matTrace(g.A) - matTrace(A0)), Math.abs(matTrace(g.B) - matTrace(B0)));
    worstInv = Math.max(worstInv, maxAbs(matSub(matMul(g.T, g.T), identity(4))));
  }
  check('every Q′ has signature (2, 2)', worstSig === '', worstSig);
  check('original integer pairs preserve Q′', worstOrig < 1e-12, `≤ ${worstOrig.toExponential(1)}`);
  check('Pᵀ·Q·P = Q′', worstCongr < 1e-9, `≤ ${worstCongr.toExponential(1)}`);
  check('conjugated pairs lie in O(Q)', worstConj < 1e-9, `≤ ${worstConj.toExponential(1)}`);
  check('traces preserved by conjugation', worstTrace < 1e-8, `≤ ${worstTrace.toExponential(1)}`);
  check('T = B·A⁻¹ is an involution in the new basis', worstInv < 1e-7, `≤ ${worstInv.toExponential(1)}`);
}

// ─── [2] factorization + swap ⟺ det ─────────────────────────────────────────

console.log('\n[2] Kronecker factorization; swap flag ⟺ det g = −1');
{
  let worstResidual = 0, detMismatches = 0, swappingT = 0;
  for (const e of hypergeometricO22Examples()) {
    const g = buildHypergeometricO22(e.id);
    for (const [name, M] of [['T', g.T], ['B', g.B], ['B⁻¹', matInverse(g.B)]] as const) {
      const f = factorRulingElement(M);
      worstResidual = Math.max(worstResidual, f.residual);
      if (f.swap !== (matDet(M) < 0)) {
        detMismatches++;
        console.log(`    ✗ ${e.id} ${name}: swap=${f.swap} but det=${matDet(M).toFixed(6)}`);
      }
      if (name === 'T' && f.swap) swappingT++;
    }
  }
  check('every T, B, B⁻¹ factors', worstResidual < 1e-8, `residual ≤ ${worstResidual.toExponential(1)}`);
  check('swap flag = (det g < 0) on all alphabet matrices', detMismatches === 0,
    `${swappingT}/15 groups have a ruling-swapping T`);
}

// ─── [3] seed + orbit cross-check vs the old Plücker classifier ─────────────

/** The plane's spanning frame walked by the RAW linear action — the
 *  independent reference (same helper as o22-ruling-circle-gates). */
function makeFrameAction(matrices: readonly Mat[], inverse: readonly number[]): GroupAction {
  return {
    numGenerators: matrices.length,
    stateDim: 8,
    inverse: Uint8Array.from(inverse),
    apply(g, src, sOff, dst, dOff): void {
      const G = matrices[g];
      for (const col of [0, 4]) {
        const x0 = src[sOff + col], x1 = src[sOff + col + 1];
        const x2 = src[sOff + col + 2], x3 = src[sOff + col + 3];
        for (let r = 0; r < 4; r++) {
          dst[dOff + col + r] =
            G[r * 4] * x0 + G[r * 4 + 1] * x1 + G[r * 4 + 2] * x2 + G[r * 4 + 3] * x3;
        }
      }
    },
    normalize(buf, off): void {
      for (const col of [0, 4]) {
        const h = Math.hypot(buf[off + col], buf[off + col + 1], buf[off + col + 2], buf[off + col + 3]);
        if (h > 0) for (let r = 0; r < 4; r++) buf[off + col + r] /= h;
      }
    },
  };
}

const rp1Dist = (p: number, q: number, r: number, s: number): number =>
  Math.abs(p * s - q * r) / (Math.hypot(p, q) * Math.hypot(r, s));

console.log('\n[3] seed + depth-5 orbit vs raw 4×4 frames + Plücker classification');
const DEPTH = 5;
for (const e of hypergeometricO22Examples()) {
  const ex = resolveO22Example(e.id)!;
  const action = makeRulingCircleAction(ex.generators, ex.involutions, ex.labels);
  const g = buildHypergeometricO22(e.id);
  // Alphabet matrices in code order: T (involution), B, B⁻¹.
  const frameAction = makeFrameAction([g.T, g.B, matInverse(g.B)], [0, 2, 1]);
  const { basepoints, seeds, note } = seedRulingCircles(action, { word: ex.rulingFallbackWord });
  check(`${e.id}: seeded`, basepoints.length > 0, note);

  let worstDist = 0, worstResidual = 0, familyMismatches = 0, nodes = 0;
  for (let s = 0; s < basepoints.length; s++) {
    const seed = seeds[s];
    const circleOrbit = generateOrbit(action, basepoints[s], DEPTH);
    const frame0 = planeFrame(seed.family, seed.point[0], seed.point[1]);
    const frameOrbit = generateOrbit(frameAction, Float64Array.of(...frame0[0], ...frame0[1]), DEPTH);
    for (let i = 0; i < circleOrbit.count; i++) {
      const cls = classifyRulingPlane(frameOrbit.vecs, i * 8);
      const c1 = circleOrbit.vecs[i * 3], c2 = circleOrbit.vecs[i * 3 + 1];
      if (cls.family !== familyOfTag(circleOrbit.vecs[i * 3 + 2])) familyMismatches++;
      worstDist = Math.max(worstDist, rp1Dist(c1, c2, cls.p, cls.q));
      worstResidual = Math.max(worstResidual, cls.residual);
    }
    nodes += circleOrbit.count;
  }
  check(`${e.id}: ${nodes} orbit nodes agree with Plücker classification`,
    familyMismatches === 0 && worstDist < 1e-8 && worstResidual < 1e-8,
    `family mismatches ${familyMismatches}, RP¹ dist ≤ ${worstDist.toExponential(1)}, ` +
    `Iso₂ residual ≤ ${worstResidual.toExponential(1)}`);
}

console.log(failures === 0 ? '\nAll o22 hypergeometric-bridge gates passed.' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
