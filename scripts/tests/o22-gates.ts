/**
 * Correctness gates for the O(2,2) isotropic-Grassmannian family.
 *
 * SCAFFOLD-AWARE: src/examples/o22/handwritten.ts starts as throwing stubs.
 * This gate first probes every hand-written input and, if any are pending,
 * prints the checklist and exits — so running this file IS the to-do list.
 * Once all stubs are filled, the full suite below runs (mirroring
 * o42-gates.ts):
 *
 *   1. THE FORM — Q has signature (2, 2); the unipotent N(…) and every
 *      catalog generator lie in O(Q) (≤1e-12).
 *   2. THE CHART — N(params)·basepoint, chart-normalized and read through the
 *      entry chart, equals `expectedChartOfUnipotent` (≤1e-12) on every
 *      hand-written test case, before and after Stiefel normalization (the
 *      chart is a function of the PLANE, not the frame).
 *   3. THE SEED — the found word is certified P_k-proximal for the spec's k
 *      (|λ_k| > |λ_{k+1}|, and |λ_k| > 1 by O(2,2)'s reciprocal spectrum
 *      pairing); subspace iteration converges; the seed is isotropic.
 *   4. ISOTROPY IS DYNAMICAL — the seeded orbit stays isotropic to depth 8,
 *      and on chart-normalized orbit planes `dependentEntryResiduals` vanish:
 *      the listed entries DETERMINE the plane (chart completeness, proven on
 *      data rather than cited).
 *   5. THE TWO RULINGS — Iso₂ (isotropic PLANES) is two disjoint circles, and
 *      the quadric chart's coordinates are exactly the two ruling-plane
 *      coordinates of the planes through each line (v₂ = ruling A,
 *      v₃ = ruling B), checked on synchronized orbits; each ruling's chart is
 *      1-dimensional with its dependent entries forced. So the 2D picture is
 *      the graph of the A↔B correspondence and its axis projections are the
 *      two circle limit sets. The ruling charts themselves round-trip the
 *      unipotent's closed form (B moves by n₁₂, A by n₁₃).
 *   7. ONE PLANE ON Iso₂ — the generic pipeline: gap-after-λ₂ word powered up
 *      on a generic 2-plane, ONE seed, ONE orbit on the disconnected flag
 *      variety, each point CLASSIFIED into its circle (Plücker patterns,
 *      cross-checked against the reference charts in gate 5). Diagonal demo:
 *      certified search must fail (tied middle spectrum), fallback seed lands
 *      at the closed-form point 1/φ, ruling-preserving ⇒ one circle. Swap
 *      group: the SAME single seed's orbit fills BOTH circles. SL(2,ℤ)×id:
 *      certified seeding succeeds, one circle swept, the other empty.
 *
 * Run:  node scripts/tests/o22-gates.ts
 */

import {
  formO22, isoChartSpec, defaultAxes, unipotentGen, expectedChartOfUnipotent,
  chartTestCases, dependentEntryResiduals, demoGenerators,
  rulingChartSpec, rulingBasepoint, expectedRulingChartOfUnipotent,
  rulingDependentResiduals, classifyRulingPlane, rulingSwap,
} from '../../src/examples/o22/handwritten.ts';
import { examples } from '../../src/examples/o22/catalog.ts';
import {
  o22Actions, seedO22, o22RulingActions, seedO22Planes,
} from '../../src/examples/o22/recipe.ts';
import {
  makeIsotropicCoords, isotropyResidual, stateDim, chartDenomRows,
  makeRulingPlaneCoords,
} from '../../src/examples/o22/isotropicChart.ts';
import {
  planeFromVectors, orthonormalizeColumns, makePlaneChartNormalizer,
  makeIsotropyResidual,
} from '../../src/core/grassmannian.ts';
import type { Mat } from '../../src/core/matrix.ts';
import { wordEigenvalues } from '../../src/core/seed.ts';
import { complexAbs } from '../../src/core/linalg.ts';
import { generateOrbit } from '../../src/core/orbit.ts';
import { formSignature, formResidual } from '../../src/core/forms.ts';

// ─── Scaffold check: probe every hand-written input ─────────────────────────

const PROBES: [string, () => unknown][] = [
  ['formO22',                  () => formO22()],
  ['isoChartSpec',             () => isoChartSpec()],
  ['defaultAxes',              () => defaultAxes()],
  ['unipotentGen',             () => unipotentGen(chartTestCases()[0])],
  ['expectedChartOfUnipotent', () => expectedChartOfUnipotent(chartTestCases()[0])],
  ['chartTestCases',           () => chartTestCases()],
  ['dependentEntryResiduals',  () => dependentEntryResiduals(new Float64Array(8))],
  ['demoGenerators',           () => demoGenerators()],
  ['rulingChartSpec',          () => rulingChartSpec('A')],
  ['rulingBasepoint',          () => rulingBasepoint('B')],
  ['expectedRulingChartOfUnipotent', () => expectedRulingChartOfUnipotent(chartTestCases()[0], 'A')],
  ['rulingDependentResiduals', () => rulingDependentResiduals(new Float64Array(8), 'B')],
  ['classifyRulingPlane',      () => classifyRulingPlane(new Float64Array(8))],
  ['rulingSwap',               () => rulingSwap()],
];
const pending: string[] = [];
for (const [name, probe] of PROBES) {
  try {
    probe();
  } catch (e) {
    if (String(e).includes('TODO')) { pending.push(name); continue; }
    // A non-TODO throw during probing is a real bug in a filled-in stub.
    console.error(`✗ ${name} threw a non-TODO error:`);
    throw e;
  }
}
if (pending.length > 0) {
  console.log('\no22 handwritten.ts — still to be filled in:');
  for (const name of pending) console.log(`  ☐ ${name}`);
  console.log(
    `\n${PROBES.length - pending.length}/${PROBES.length} inputs present; ` +
    'the full gates run once all are implemented.',
  );
  process.exit(1);
}

// ─── Full suite ─────────────────────────────────────────────────────────────

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  — ${detail}` : ''}`);
  if (!ok) failures++;
}

const Q = formO22();
const spec = isoChartSpec();
const N = spec.n, K = spec.k, DIM = spec.entries.length;

console.log('\n[1] the form Q');
{
  const sig = formSignature(Q);
  check('signature (2, 2)', sig.pos === 2 && sig.neg === 2 && sig.zero === 0,
    `(${sig.pos}, ${sig.neg}, ${sig.zero})`);
  for (const p of chartTestCases()) {
    const dev = formResidual(unipotentGen(p), Q);
    check(`N(${JSON.stringify(p)}) ∈ O(Q)`, dev <= 1e-12, `residual ${dev.toExponential(2)}`);
  }
  for (const e of examples()) {
    const dev = Math.max(...e.generators.map((m) => formResidual(m, Q)));
    check(`catalog '${e.id}' generators ∈ O(Q)`, dev <= 1e-12, `max residual ${dev.toExponential(2)}`);
  }
}

console.log('\n[2] chart round-trip (hand-written reference)');
{
  const coordsOf = makeIsotropicCoords();
  for (const p of chartTestCases()) {
    const g = unipotentGen(p);
    // Columns of N·basepoint = the denomRows-columns of N.
    const col = (j: number): number[] => Array.from({ length: N }, (_, r) => g[r * N + j]);
    const cols = spec.denomRows.map(col);
    const state = planeFromVectors(cols);
    const expected = expectedChartOfUnipotent(p);
    const got = new Float64Array(DIM);
    const okRaw = coordsOf(state, 0, got, 0);
    let devRaw = 0;
    for (let i = 0; i < DIM; i++) devRaw = Math.max(devRaw, Math.abs(got[i] - expected[i]));
    // Same plane, different frame (reversed + orthonormalized).
    const swapped = planeFromVectors([...cols].reverse());
    orthonormalizeColumns(swapped, 0, N, K);
    const got2 = new Float64Array(DIM);
    const okOrth = coordsOf(swapped, 0, got2, 0);
    let devOrth = 0;
    for (let i = 0; i < DIM; i++) devOrth = Math.max(devOrth, Math.abs(got2[i] - expected[i]));
    const tag = JSON.stringify(p);
    check(`raw frame       ${tag}`, okRaw && devRaw <= 1e-12, `dev ${devRaw.toExponential(2)}`);
    check(`orthonormalized ${tag}`, okOrth && devOrth <= 1e-12, `dev ${devOrth.toExponential(2)}`);
    check(`isotropic       ${tag}`, isotropyResidual(state) <= 1e-12,
      `‖XᵀQX‖ ${isotropyResidual(state).toExponential(2)}`);
  }
}

console.log(`\n[3] seed (P${K}-proximal word → attracting isotropic ${K}-plane)`);
const actions = o22Actions(examples()[0].generators);
const seed = seedO22(actions);
{
  check('a certified word was found (no fallback)', !seed.fallback, `γ = ${seed.name}`);
  const eigs = wordEigenvalues(actions.vecAction, seed.word);
  const m = eigs.map(complexAbs);
  check(`|λ${K}| > 1 (forced by reciprocal pairing)`, m[K - 1] > 1, `|λ${K}| = ${m[K - 1].toFixed(4)}`);
  check(`|λ${K}| > |λ${K + 1}| (P${K}-proximal)`, m[K - 1] > m[K] * (1 + 1e-6),
    `|λ${K}| = ${m[K - 1].toFixed(4)}, |λ${K + 1}| = ${m[K].toFixed(4)}`);
  check('subspace iteration converged', seed.drift <= 1e-8, `drift ${seed.drift.toExponential(2)}`);
  check('seed plane is isotropic', isotropyResidual(seed.basepoint) <= 1e-9,
    `‖XᵀQX‖ ${isotropyResidual(seed.basepoint).toExponential(2)}`);
}

console.log(`\n[4] orbit stays on Iso${K} (depth 8) + chart completeness`);
{
  const orbit = generateOrbit(actions.planeAction, seed.basepoint, 8);
  let worst = 0;
  for (let i = 0; i < orbit.count; i++) {
    worst = Math.max(worst, isotropyResidual(orbit.vecs, i * stateDim()));
  }
  let finite = true;
  for (let i = 0; i < orbit.count * stateDim(); i++) {
    if (!Number.isFinite(orbit.vecs[i])) finite = false;
  }
  check(`${orbit.count} states finite`, finite);
  check('max ‖XᵀQX‖ ≤ 1e-9', worst <= 1e-9, `worst ${worst.toExponential(2)}`);

  const toChart = makePlaneChartNormalizer(N, K, chartDenomRows());
  const M = new Float64Array(stateDim());
  let depDev = 0, tested = 0;
  for (let i = 0; i < orbit.count; i += 97) {
    if (!toChart(orbit.vecs, i * stateDim(), M, 0)) continue;
    tested++;
    for (const r of dependentEntryResiduals(M)) depDev = Math.max(depDev, Math.abs(r));
  }
  check(`dependent entries determined by the chart (${tested} planes)`,
    tested > 50 && depDev <= 1e-10, `max residual ${depDev.toExponential(2)}`);
}

console.log('\n[5] the two rulings vs the quadric chart');
{
  // Iso₂(R^{2,2}) — the space of isotropic PLANES — is two disjoint circles,
  // the two rulings of the quadric, and the family now carries them as
  // first-class pipelines (o22RulingActions + rulingChartSpec). First the
  // closed-form round trip per ruling (the unipotent moves ruling B by n₁₂
  // and ruling A by n₁₃), then the identification with the quadric chart on
  // synchronized orbits (same alphabet → same BFS order): a point of the
  // quadric is the same data as the PAIR of planes through it, and the line
  // chart's coordinates are exactly the two plane coordinates — the 2D
  // limit-set picture is the graph of the A↔B correspondence.
  const gens = examples()[0].generators;
  const rulActs = o22RulingActions(gens);

  for (const family of ['A', 'B'] as const) {
    const coordsOf = makeRulingPlaneCoords(family);
    const got = new Float64Array(1);
    for (const p of chartTestCases()) {
      const g: Mat = unipotentGen(p);
      // N·basepoint: the basepoint spans e_{denomRows}, so its image's
      // spanning vectors are those columns of N.
      const cols = rulingChartSpec(family).denomRows.map((j) =>
        Array.from({ length: 4 }, (_, r) => g[r * 4 + j]));
      const state = planeFromVectors(cols);
      const expected = expectedRulingChartOfUnipotent(p, family);
      const okRaw = coordsOf(state, 0, got, 0);
      const devRaw = Math.abs(got[0] - expected);
      const swapped = planeFromVectors([...cols].reverse());
      orthonormalizeColumns(swapped, 0, 4, 2);
      const okOrth = coordsOf(swapped, 0, got, 0);
      const devOrth = Math.abs(got[0] - expected);
      check(`ruling ${family} round-trip ${JSON.stringify(p)}`,
        okRaw && okOrth && devRaw <= 1e-12 && devOrth <= 1e-12,
        `dev raw ${devRaw.toExponential(2)}, orth ${devOrth.toExponential(2)}`);
      // The Plücker classifier agrees with the known component + coordinate
      // (frame-independent: checked on the orthonormalized frame).
      const cls = classifyRulingPlane(swapped);
      const devCls = Math.abs(cls.p - expected * cls.q) / Math.hypot(cls.p, cls.q);
      check(`classifier: ruling ${family} ${JSON.stringify(p)}`,
        cls.family === family && cls.residual <= 1e-12 && devCls <= 1e-12,
        `family ${cls.family}, residual ${cls.residual.toExponential(2)}`);
    }
  }

  const lineOrbit = generateOrbit(o22Actions(gens).planeAction,
    planeFromVectors([[0, 0, 0, 1]]), 6);
  const orbitA = generateOrbit(rulActs.planeAction,
    planeFromVectors(rulingBasepoint('A')), 6);
  const orbitB = generateOrbit(rulActs.planeAction,
    planeFromVectors(rulingBasepoint('B')), 6);

  const lineCoords = makeIsotropicCoords();
  const chartA = makePlaneChartNormalizer(4, 2, rulingChartSpec('A').denomRows);
  const chartB = makePlaneChartNormalizer(4, 2, rulingChartSpec('B').denomRows);
  const v = new Float64Array(2), MA = new Float64Array(8), MB = new Float64Array(8);
  let devPair = 0, devRuling = 0, compared = 0;
  for (let i = 0; i < lineOrbit.count; i++) {
    const okL = lineCoords(lineOrbit.vecs, i * 4, v, 0);
    const okA = chartA(orbitA.vecs, i * 8, MA, 0);
    const okB = chartB(orbitB.vecs, i * 8, MB, 0);
    if (!okL || !okA || !okB) continue;
    compared++;
    // Line coords (v₃, v₂) vs the ruling chart entries.
    devPair = Math.max(devPair, Math.abs(v[1] - MA[0]), Math.abs(v[0] - MB[0]));
    // 1-dimensionality of each ruling: the other entries are forced.
    for (const r of rulingDependentResiduals(MA, 'A')) devRuling = Math.max(devRuling, Math.abs(r));
    for (const r of rulingDependentResiduals(MB, 'B')) devRuling = Math.max(devRuling, Math.abs(r));
  }
  check(`v₂ = ruling-A coordinate, v₃ = ruling-B coordinate (${compared} flags)`,
    compared > 500 && devPair <= 1e-9, `max dev ${devPair.toExponential(2)}`);
  check('each ruling is 1-dimensional (dependent entries forced)',
    devRuling <= 1e-9, `max dev ${devRuling.toExponential(2)}`);
}

console.log('\n[6] the (Γ, id) catalog entry — limit set is one grid line');
{
  // SL(2,ℤ) × id: no element is P₁-proximal (identity factor doubles every
  // eigenvalue), so the certified search must fail and the catalog's
  // fallbackWord must carry the seed; the orbit then stays pinned to the
  // ruling-B plane of the basepoint — the v₃ = 0 coordinate axis — while v₂
  // sweeps SL(2,ℤ)'s full-circle limit set.
  const ex = examples().find((e) => e.id === 'o22-sl2-times-id')!;
  const acts = o22Actions(ex.generators);
  const s = seedO22(acts, {
    fallbackWord: ex.seedFallbackWord,
    start: planeFromVectors(ex.seedStartVectors!),
    maxLen: 5,
  });
  check('certified search fails, fallback word used', s.fallback, `γ = ${s.name}`);
  check('fallback seed is isotropic', isotropyResidual(s.basepoint) <= 1e-12,
    `‖XᵀQX‖ ${isotropyResidual(s.basepoint).toExponential(2)}`);
  const orb = generateOrbit(acts.planeAction, s.basepoint, 8);
  const coordsOf = makeIsotropicCoords();
  const c = new Float64Array(2);
  let maxV3 = 0, spread = 0, inChart = 0, worstIso = 0;
  for (let i = 0; i < orb.count; i++) {
    worstIso = Math.max(worstIso, isotropyResidual(orb.vecs, i * 4));
    if (!coordsOf(orb.vecs, i * 4, c, 0)) continue;
    inChart++;
    maxV3 = Math.max(maxV3, Math.abs(c[0]));
    spread = Math.max(spread, Math.abs(c[1]));
  }
  check('orbit stays isotropic', worstIso <= 1e-9, `worst ${worstIso.toExponential(2)}`);
  check(`orbit pinned to the v₃ = 0 axis (${inChart} pts)`,
    inChart > 1000 && maxV3 <= 1e-9, `max |v₃| ${maxV3.toExponential(2)}`);
  check('v₂ genuinely moves along the axis', spread > 1, `max |v₂| ${spread.toFixed(1)}`);
}

console.log('\n[7] ONE plane on Iso₂ — generic seeding + component classification');
{
  // The user's pipeline: find a word with a gap after λ₂, power it up on a
  // GENERIC 2-plane (no hand-picked start), orbit that single seed on the
  // disconnected flag variety, and classify each orbit point into its circle.
  const iso2Residual = makeIsotropyResidual(Q, 2);
  const invPhi = (Math.sqrt(5) - 1) / 2;

  /** Orbit stats: worst isotropy/classification residuals, per-family counts,
   *  and affine coordinate spread per family. */
  const orbitStats = (orbit: ReturnType<typeof generateOrbit>) => {
    let worstIso = 0, worstCls = 0;
    const count = { A: 0, B: 0 };
    const spread = { A: 0, B: 0 };
    for (let i = 0; i < orbit.count; i++) {
      worstIso = Math.max(worstIso, iso2Residual(orbit.vecs, i * 8));
      const cls = classifyRulingPlane(orbit.vecs, i * 8);
      worstCls = Math.max(worstCls, cls.residual);
      count[cls.family]++;
      if (Math.abs(cls.q) > 1e-3 * Math.hypot(cls.p, cls.q)) {
        spread[cls.family] = Math.max(spread[cls.family], Math.abs(cls.p / cls.q));
      }
    }
    return { worstIso, worstCls, count, spread };
  };

  // (a) diagonal demo group: both factors share a spectrum, so |λ₂| = |λ₃|
  // for every word and the certified search MUST fail; the fallback
  // γ = b·a ↔ (lu, lu) is hyperbolic on each circle with attracting
  // eigenvector (1, φ) — wherever the generic iteration lands, its circle
  // coordinate must be 1/φ = (√5 − 1)/2 (closed-form reference).
  const ex = examples()[0];
  const acts = o22RulingActions(ex.generators, ex.involutions);
  const s = seedO22Planes(acts, { fallbackWord: ex.rulingFallbackWord });
  check('demo: certified search fails, fallback used', s.fallback, `γ = ${s.name}`);
  check('demo: generic iteration converged', s.drift <= 1e-8, `drift ${s.drift.toExponential(2)}`);
  check('demo: seed is isotropic', iso2Residual(s.basepoint) <= 1e-9,
    `‖XᵀQX‖ ${iso2Residual(s.basepoint).toExponential(2)}`);
  const cls = classifyRulingPlane(s.basepoint);
  check('demo: seed classified onto Iso₂', cls.residual <= 1e-9,
    `residual ${cls.residual.toExponential(2)}`);
  check(`demo: seed = attracting point 1/φ (landed in ruling ${cls.family})`,
    Math.abs(cls.p / cls.q - invPhi) <= 1e-9,
    `coord ${(cls.p / cls.q).toFixed(6)} vs ${invPhi.toFixed(6)}`);

  const st = orbitStats(generateOrbit(acts.planeAction, s.basepoint, 8));
  check('demo: orbit stays on Iso₂', st.worstIso <= 1e-9 && st.worstCls <= 1e-9,
    `iso ${st.worstIso.toExponential(2)}, cls ${st.worstCls.toExponential(2)}`);
  check('demo: ruling-preserving group ⇒ ONE circle',
    st.count[cls.family] > 1000 && st.count[cls.family === 'A' ? 'B' : 'A'] === 0,
    `${st.count.A} in A, ${st.count.B} in B`);
  check('demo: orbit sweeps its circle', st.spread[cls.family] > 1,
    `max |t| ${st.spread[cls.family].toFixed(1)}`);

  // (b) the swap group: S exchanges the circles, so the SAME single seed's
  // orbit fills BOTH components.
  const exS = examples().find((e) => e.id === 'o22-demo-swap')!;
  const actsS = o22RulingActions(exS.generators, exS.involutions);
  const sS = seedO22Planes(actsS, {
    fallbackWord: exS.rulingFallbackWord,
    maxLen: exS.rulingSeedMaxLen,
  });
  check('swap: fallback used (every word still ties λ₂, λ₃)', sS.fallback, `γ = ${sS.name}`);
  const stS = orbitStats(generateOrbit(actsS.planeAction, sS.basepoint, 7));
  check('swap: orbit stays on Iso₂', stS.worstIso <= 1e-9 && stS.worstCls <= 1e-9,
    `iso ${stS.worstIso.toExponential(2)}, cls ${stS.worstCls.toExponential(2)}`);
  check('swap: ONE seed, BOTH circles', stS.count.A > 500 && stS.count.B > 500,
    `${stS.count.A} in A, ${stS.count.B} in B`);
  check('swap: both circles swept', stS.spread.A > 1 && stS.spread.B > 1,
    `max |t| A ${stS.spread.A.toFixed(1)}, B ${stS.spread.B.toFixed(1)}`);

  // (c) SL(2,ℤ) × id: the doubled spectrum {a, a, 1/a, 1/a} has a genuine
  // gap AFTER λ₂, so generic seeding is certified (even though k = 1 seeding
  // needed a fallback) and lands in the moving factor's circle; the orbit
  // stays there — the other circle is honestly empty.
  const ex2 = examples().find((e) => e.id === 'o22-sl2-times-id')!;
  const acts2 = o22RulingActions(ex2.generators, ex2.involutions);
  const s2 = seedO22Planes(acts2);
  check('Γ×id: certified P₂-proximal word found', !s2.fallback,
    `γ = ${s2.name}, |λ₂| = ${s2.lambdaMax.toFixed(4)}`);
  check('Γ×id: iteration converged', s2.drift <= 1e-8, `drift ${s2.drift.toExponential(2)}`);
  const cls2 = classifyRulingPlane(s2.basepoint);
  check('Γ×id: seed lands in the moving factor\'s circle (A)', cls2.family === 'A',
    `family ${cls2.family}, residual ${cls2.residual.toExponential(2)}`);
  const st2 = orbitStats(generateOrbit(acts2.planeAction, s2.basepoint, 8));
  check('Γ×id: one circle swept, the other empty',
    st2.count.A > 1000 && st2.count.B === 0 && st2.spread.A > 1,
    `${st2.count.A} in A (max |t| ${st2.spread.A.toFixed(1)}), ${st2.count.B} in B`);
}

console.log(`\n${failures === 0 ? 'all gates passed' : `${failures} gate(s) FAILED`}`);
if (failures > 0) process.exit(1);
