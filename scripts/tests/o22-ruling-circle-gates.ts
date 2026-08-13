/**
 * Correctness gates for the CIRCLE-COORDINATE Iso₂ pipeline
 * (src/examples/o22/rulings.ts) — the fresh start that makes the two ruling
 * circles the state space itself. Verified against the OLD, independent
 * machinery (handwritten.ts's Plücker classifier and `factorPair`), so
 * neither derivation trusts the other:
 *
 *   1. FACTOR ROUNDTRIP — `factorRulingElement` un-folds `factorPair(A, B)`
 *      (Max's hand-written Kronecker pattern) back to a pair reconstructing
 *      the same 4×4 (≤1e-12), swap=false, det-normalized; incl. the
 *      det A = det B = −1 component.
 *   2. UNIPOTENT CLOSED FORM — N(n₁₂, n₁₃) factors as A = [[1,n₁₃],[0,1]],
 *      B = [[1,n₁₂],[0,1]]: the independent confirmation that circle A is
 *      moved by n₁₃ and circle B by n₁₂ (`expectedRulingChartOfUnipotent`).
 *   3. SWAP DETECTION — S itself factors as (swap, I, I); K·S factors as
 *      (swap, A, B) with A⊗B = K.
 *   4. ORBIT CROSS-CHECK — for EVERY catalog example, the full
 *      non-backtracking orbit (depth 6) computed two ways: (i) the circle
 *      action (one 2×2 per step), (ii) the raw 4×4 matrices pushed through
 *      the plane's spanning frame, classified per node by the old Plücker
 *      patterns. Same circle and same RP¹ point at every node (≤1e-8).
 *   5. SEEDS — each circle's seed is projectively fixed by its word's 2×2
 *      self-map AND by the word's 4×4 matrix acting on its plane frame; the
 *      frame contains the word's dominant eigendirection (power iteration) —
 *      i.e. the seed planes ARE span(v₁,v₂) and span(v₁,v₃) of the word's
 *      eigenbasis, the two ruling planes through ξ₊ on the quadric.
 *
 * Run:  node scripts/tests/o22-ruling-circle-gates.ts
 */

import {
  factorPair, unipotentGen, rulingSwap, classifyRulingPlane,
} from '../../src/examples/o22/handwritten.ts';
import {
  planeFrame, kron2, factorRulingElement, makeRulingCircleAction,
  seedRulingCircles, wordCircleSelfMap, familyOfTag,
} from '../../src/examples/o22/rulings.ts';
import { examples } from '../../src/examples/o22/catalog.ts';
import { type Mat, mat, matMul } from '../../src/core/matrix.ts';
import { generatingSet } from '../../src/core/matrixAction.ts';
import type { GroupAction } from '../../src/core/group.ts';
import { generateOrbit } from '../../src/core/orbit.ts';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  — ${detail}` : ''}`);
  if (!ok) failures++;
}

const maxAbsDiff = (P: Mat, Q: Mat): number => {
  let m = 0;
  for (let i = 0; i < P.length; i++) m = Math.max(m, Math.abs(P[i] - Q[i]));
  return m;
};

/** Projective distance between [p:q] and [r:s] on RP¹ (unit-normalized cross). */
const rp1Dist = (p: number, q: number, r: number, s: number): number =>
  Math.abs(p * s - q * r) / (Math.hypot(p, q) * Math.hypot(r, s));

// ─── [1] factor roundtrip on factorPair ─────────────────────────────────────

console.log('\n[1] factorRulingElement ∘ factorPair = identity on (A, B) pairs');
{
  const PAIRS: [number[][], number[][]][] = [
    [[[2, 1], [1, 1]], [[1, 3], [0, 1]]],                    // det (+1, +1)
    [[[0, 1], [-1, 0]], [[5, 2], [2, 1]]],                   // rotation × hyperbolic
    [[[0, 1], [1, 0]], [[1, 0], [0, -1]]],                   // det (−1, −1) component
    [[[3, 0], [0, 1 / 3]], [[5 / 4, 3 / 4], [3 / 4, 5 / 4]]],
  ];
  for (const [A, B] of PAIRS) {
    const g = factorPair(A, B);
    const f = factorRulingElement(g);
    const err = maxAbsDiff(kron2(f.A, f.B), g);
    const detOk = Math.abs(Math.abs(f.A[0] * f.A[3] - f.A[1] * f.A[2]) - 1) < 1e-12;
    check(`[[${A}],[${B}]]`, !f.swap && err < 1e-12 && detOk,
      `recon ${err.toExponential(1)}, residual ${f.residual.toExponential(1)}`);
  }
}

// ─── [2] the unipotent's closed-form factors ────────────────────────────────

console.log('\n[2] N(n₁₂, n₁₃) = [[1,n₁₃],[0,1]] ⊗ [[1,n₁₂],[0,1]]');
{
  const n12 = Math.SQRT2, n13 = Math.PI / 7;
  const f = factorRulingElement(unipotentGen({ n12, n13 }));
  const scaleA = f.A[0], scaleB = f.B[0];
  const errA = maxAbsDiff(Float64Array.from(f.A, (v) => v / scaleA), mat([[1, n13], [0, 1]]));
  const errB = maxAbsDiff(Float64Array.from(f.B, (v) => v / scaleB), mat([[1, n12], [0, 1]]));
  check('A moves circle A by n₁₃', !f.swap && errA < 1e-12, `err ${errA.toExponential(1)}`);
  check('B moves circle B by n₁₂', errB < 1e-12, `err ${errB.toExponential(1)}`);
}

// ─── [3] swap detection ─────────────────────────────────────────────────────

console.log('\n[3] ruling-swapping elements');
{
  const fS = factorRulingElement(rulingSwap());
  const I2 = mat([[1, 0], [0, 1]]);
  check('S factors as (swap, I, I)',
    fS.swap && maxAbsDiff(Float64Array.from(fS.A, (v) => v / fS.A[0]), I2) < 1e-12
            && maxAbsDiff(Float64Array.from(fS.B, (v) => v / fS.B[0]), I2) < 1e-12);

  const A = [[2, 1], [1, 1]], B = [[1, -3], [0, 1]];
  const K = factorPair(A, B);
  const f = factorRulingElement(matMul(K, rulingSwap()));
  const err = maxAbsDiff(kron2(f.A, f.B), K);
  check('K·S factors as (swap, A, B) with A⊗B = K', f.swap && err < 1e-12,
    `recon ${err.toExponential(1)}`);
}

// ─── [4] orbit cross-check: circle dynamics vs raw 4×4 on frames ────────────

/** The plane's spanning frame walked by the RAW linear action — the
 *  independent reference. State = (u, v) ∈ R⁴×R⁴, per-column matvec. */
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

console.log('\n[4] orbit cross-check per catalog example (depth 6, every node)');
const DEPTH = 6;
for (const ex of examples()) {
  const action = makeRulingCircleAction(ex.generators, ex.involutions);
  const alph = generatingSet(ex.generators.map((M, i) => ({ M, involution: ex.involutions?.[i] })));
  const frameAction = makeFrameAction(alph.matrices, alph.inverse);
  const { basepoints, seeds, note } = seedRulingCircles(action, { word: ex.rulingFallbackWord });
  check(`${ex.id}: seeded`, basepoints.length > 0, note);

  for (let s = 0; s < basepoints.length; s++) {
    const seed = seeds[s];
    const circleOrbit = generateOrbit(action, basepoints[s], DEPTH);
    const frame0 = planeFrame(seed.family, seed.point[0], seed.point[1]);
    const frameOrbit = generateOrbit(frameAction, Float64Array.of(...frame0[0], ...frame0[1]), DEPTH);

    let worstDist = 0, worstResidual = 0, familyMismatches = 0;
    for (let i = 0; i < circleOrbit.count; i++) {
      const cls = classifyRulingPlane(frameOrbit.vecs, i * 8);
      const c1 = circleOrbit.vecs[i * 3], c2 = circleOrbit.vecs[i * 3 + 1];
      if (cls.family !== familyOfTag(circleOrbit.vecs[i * 3 + 2])) familyMismatches++;
      worstDist = Math.max(worstDist, rp1Dist(c1, c2, cls.p, cls.q));
      worstResidual = Math.max(worstResidual, cls.residual);
    }
    check(`${ex.id}: seed ${seed.family} — ${circleOrbit.count} nodes agree with Plücker classification`,
      familyMismatches === 0 && worstDist < 1e-8 && worstResidual < 1e-8,
      `family mismatches ${familyMismatches}, RP¹ dist ≤ ${worstDist.toExponential(1)}, ` +
      `Iso₂ residual ≤ ${worstResidual.toExponential(1)}`);
  }
}

// ─── [5] seeds: fixed by the word, and = span(v₁,v₂) / span(v₁,v₃) ──────────

console.log('\n[5] seed certificates');
for (const ex of examples()) {
  const action = makeRulingCircleAction(ex.generators, ex.involutions);
  const alph = generatingSet(ex.generators.map((M, i) => ({ M, involution: ex.involutions?.[i] })));
  const { seeds } = seedRulingCircles(action, { word: ex.rulingFallbackWord });

  for (const seed of seeds) {
    // (a) fixed by the word's 2×2 self-map of its circle.
    const { M } = wordCircleSelfMap(action.factors, seed.word, seed.family);
    const [p, q] = seed.point;
    const fixErr = rp1Dist(M[0] * p + M[1] * q, M[2] * p + M[3] * q, p, q);
    check(`${ex.id}: ξ(${seed.family}) fixed by its Möbius self-map`, fixErr < 1e-12,
      `dist ${fixErr.toExponential(1)}, ${seed.kind}`);

    // (b) the plane frame is invariant under the word's 4×4 matrix and
    //     contains its dominant eigendirection: uniquely pins the plane as
    //     span(v₁,v₂) (family A) or span(v₁,v₃) (family B).
    const times = seed.doubled ? 2 : 1;
    let W4 = mat([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]);
    for (let t = 0; t < times; t++) for (const g of seed.word) W4 = matMul(alph.matrices[g], W4);

    const frame = planeFrame(seed.family, p, q).map((v) => Float64Array.from(v));
    const inSpan = (w: Float64Array): number => {
      // residual of least-squares projection onto span(frame) (frame cols are
      // orthogonal by construction: ⟨u,v⟩ = 0 for both families).
      const proj = new Float64Array(4);
      for (const col of frame) {
        const c = w.reduce((acc, wi, k) => acc + wi * col[k], 0)
                / col.reduce((acc, ci) => acc + ci * ci, 0);
        for (let k = 0; k < 4; k++) proj[k] += c * col[k];
      }
      return Math.hypot(...w.map((wi, k) => wi - proj[k])) / Math.hypot(...w);
    };

    const invErr = Math.max(...frame.map((col) => {
      const img = new Float64Array(4);
      for (let r = 0; r < 4; r++) {
        for (let k = 0; k < 4; k++) img[r] += W4[r * 4 + k] * col[k];
      }
      return inSpan(img);
    }));
    check(`${ex.id}: P_${seed.family}(ξ) is W-invariant`, invErr < 1e-10,
      `residual ${invErr.toExponential(1)}`);

    if (seed.kind === 'hyperbolic') {
      let v1 = Float64Array.of(0.31, -0.47, 0.62, 0.55);
      for (let it = 0; it < 300; it++) {
        const nxt = new Float64Array(4);
        for (let r = 0; r < 4; r++) {
          for (let k = 0; k < 4; k++) nxt[r] += W4[r * 4 + k] * v1[k];
        }
        const h = Math.hypot(...nxt);
        for (let r = 0; r < 4; r++) nxt[r] /= h;
        v1 = nxt;
      }
      const domErr = inSpan(v1);
      check(`${ex.id}: P_${seed.family}(ξ) contains ξ₊(W) — the eigenvector construction`,
        domErr < 1e-8, `residual ${domErr.toExponential(1)}`);
    }
  }
}

console.log(failures === 0 ? '\nAll o22 ruling-circle gates passed.' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
