/**
 * Gates for the paper figure set (src/examples/hypergeometric/paperFigures.ts).
 *
 *   node scripts/tests/sp6-paper-gates.ts
 *
 * FIGURES is meant to be edited as you curate, so these checks guard the two
 * claims the paper makes about it:
 *
 *   1. Every figure resolves to a real group and yields a valid degree-6
 *      symplectic companion pair.
 *   2. γ = TBT — the word §5 names — is loxodromic for EVERY figure, with
 *      spectral gap |λ₁/λ₂| ≥ 10, which is what §5 asserts. This is the check
 *      that catches a bad swap: pick an arithmetic group whose TBT gap is 3 and
 *      the pinned-seed story in the text stops being true.
 *
 * Plus housekeeping: unique ids, the three-row structure the figure grid
 * assumes, and the demo → render-script framing round trip (3, below).
 *
 *   3. A framing saved in the demo is the framing the render script uses. The
 *      file carries nine of them, one per panel, so this is the one demo whose
 *      preset is not a flat ViewPreset — and a writer and a reader that disagree
 *      about its shape silently render the wrong figure with the wrong camera,
 *      which is exactly what happened before `paperPreset` owned both ends.
 */
import {
  FIGURES, ROW_TITLES, figureExample, figureAction, seedPaperFigure,
  PAPER_MIN_GAP, PAPER_SEED_NAME, type FigureRow,
} from '../../src/examples/hypergeometric/paperFigures.ts';
import { validateAllSymplectic } from '../../src/examples/hypergeometric/validate.ts';
import { paperPresetFile, framingFor, framingsFrom } from '../../src/examples/hypergeometric/paperPreset.ts';
import type { ViewPreset } from '../../src/examples/hypergeometric/viewPreset.ts';

let failures = 0;
const fail = (m: string) => { console.error(`  FAIL  ${m}`); failures++; };
const pass = (m: string) => console.log(`  ok    ${m}`);

// ─── Structure ──────────────────────────────────────────────────────────────

console.log('\nfigure list');
const ids = FIGURES.map((f) => f.id);
if (new Set(ids).size === ids.length) pass(`${ids.length} figures, ids unique`);
else fail(`duplicate figure id among ${ids.join(', ')}`);

const byRow = FIGURES.reduce<Record<string, number>>((m, f) => ((m[f.row] = (m[f.row] ?? 0) + 1), m), {});
for (const row of Object.keys(ROW_TITLES) as FigureRow[]) {
  const n = byRow[row] ?? 0;
  if (n === 3) pass(`row '${row}' (${ROW_TITLES[row]}): 3 panels`);
  else fail(`row '${row}' has ${n} panels, the 3×3 grid wants 3`);
}

// Rows 1 and 2 teach a signature, so their members must not share a parameter —
// otherwise a reader can attribute the shared look to the parameter, not the
// status. Warn (not fail): it is an editorial judgement, not a correctness bug.
for (const row of ['arithmetic', 'thin'] as const) {
  const members = FIGURES.filter((f) => f.row === row).map(figureExample);
  const alphas = new Set(members.map((e) => [...e.alpha].sort().join(',')));
  if (alphas.size === members.length) pass(`row '${row}': all ${members.length} α distinct`);
  else console.log(`  warn  row '${row}': only ${alphas.size} distinct α among ${members.length} panels — a reader could read the shared look off α rather than off the status`);
}

// ─── Structural validity ────────────────────────────────────────────────────

console.log('\nstructural');
const results = validateAllSymplectic(FIGURES.map(figureExample));
const bad = results.filter((r) => !r.passed);
if (bad.length === 0) pass(`all ${results.length} figures yield a valid symplectic companion pair`);
else for (const r of bad) fail(`${r.example.label}: ${r.errors.join('; ')}`);

// ─── The pinned seed, and the §5 spectral-gap claim ─────────────────────────

console.log(`\npinned seed γ = ${PAPER_SEED_NAME}, spectral gap (§5 claims ≥ ${PAPER_MIN_GAP})`);
let worst = { label: '', gap: Infinity };
for (const f of FIGURES) {
  const ex = figureExample(f);
  const s = seedPaperFigure(figureAction(f));
  const line = `${f.label} ${ex.label.padEnd(6)} |λ₁| = ${s.lambdaMax.toFixed(3).padStart(9)}  gap = ${s.gap.toFixed(3).padStart(8)}`;
  if (!Number.isFinite(s.lambdaMax) || s.lambdaMax <= 1) fail(`${line}  — TBT is not loxodromic here`);
  else if (!s.meetsGap) fail(`${line}  — below the ≥${PAPER_MIN_GAP} claimed in §5`);
  else console.log(`  ok    ${line}`);
  if (s.gap < worst.gap) worst = { label: `${f.label} ${ex.label}`, gap: s.gap };
}
console.log(`  info  tightest gap: ${worst.label} at ${worst.gap.toFixed(3)}`);

// ─── The framing round trip: demo writes → render script reads ──────────────
//
// Exercised through JSON, because the file is the contract — a shape that only
// survives in memory is not a shape the renderer can read.

console.log('\nsaved framing (demo → outputs/presets/sp6-paper-view-preset.json → render)');

const framing = (id: string, depth: number, x: number): ViewPreset => ({
  exampleId: id,
  previewDepth: depth,
  colorScheme: 'grayscale',
  projection: { denom: [1, 0, 0, 0, 0, 0], rowX: [0, 1, 0, 0, 0, 0], rowY: [0, 0, 1, 0, 0, 0], rowZ: [0, 0, 0, 1, 0, 0], label: `chart-${id}` },
  camera: { position: [x, 0, 0], target: [0, 0, 0], up: [0, 1, 0], fov: 45, aspect: 1.6, near: 0.01, far: 100 },
  viewport: { width: 1600, height: 1000 },
});

const saved = { c32: framing('c32', 12, 1), 'dom-nested': framing('dom-nested', 11, 2) };
const onDisk = JSON.parse(JSON.stringify(paperPresetFile(saved['dom-nested'], saved))) as unknown;

// No id on the command line → the figure framed last, i.e. what was on screen.
const bare = framingFor(onDisk, null);
if (bare?.exampleId === 'dom-nested' && bare.camera.position[0] === 2 && bare.previewDepth === 11) {
  pass('no id renders the figure framed last, with its own camera');
} else fail(`no id gave ${bare?.exampleId ?? 'nothing'} (expected dom-nested framed at x=2)`);

// A named id → that panel's framing, not the last one's camera.
const named = framingFor(onDisk, 'c32');
if (named?.exampleId === 'c32' && named.camera.position[0] === 1 && named.projection.label === 'chart-c32') {
  pass('a named id renders that panel’s own camera and chart');
} else fail(`id 'c32' gave ${named?.exampleId ?? 'nothing'} (expected c32 framed at x=1)`);

// An unframed figure must NOT borrow a camera — the driver autofits instead.
if (framingFor(onDisk, 'thin-1') === null) pass('an unframed figure falls back to the autofit');
else fail("id 'thin-1' borrowed another panel's framing instead of falling back");

// The demo re-reads its own file at startup, and drops ids no longer in FIGURES.
const reloaded = framingsFrom(onDisk, (id) => FIGURES.some((f) => f.id === id));
if (reloaded.size === 2 && reloaded.get('c32')?.camera.position[0] === 1) pass('the demo reloads all saved framings');
else fail(`reload recovered ${reloaded.size}/2 framings`);
if (framingsFrom(onDisk, (id) => id !== 'c32').has('c32')) fail('a renamed figure resurrected its orphaned framing');
else pass('a framing whose figure id is gone is dropped');

// Nothing framed yet: the file is still valid, and asks for the autofit.
const empty = JSON.parse(JSON.stringify(paperPresetFile(null, {}))) as unknown;
if (framingFor(empty, null) === null && framingFor(empty, 'c32') === null) pass('an empty file renders as autofit, not as a crash');
else fail('an empty framing file produced a framing');

console.log(failures === 0 ? '\nPASS\n' : `\nFAIL — ${failures} problem(s)\n`);
process.exit(failures === 0 ? 0 : 1);
