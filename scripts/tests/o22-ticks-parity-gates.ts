/**
 * Parity gate for the o22 flag-manifold fast-tick renderer
 * (scripts/render/o22-flag-manifold.ts `--draw ticks` vs `--draw ticks-direct`).
 *
 * The fast path accumulates POINTS during the DFS and redistributes each
 * occupied pixel radially afterwards (renderDriver's transformAccumulator);
 * the direct path walks every node's projected segment. Same mathematics, so
 * the two accumulators must agree:
 *
 *   1. identical image dimensions (same auto-frame);
 *   2. total accumulated mass within 5% (the only difference is per-node
 *      float endpoints vs pixel-quantized endpoints, ±1 step per tick);
 *   3. Pearson correlation ≥ 0.95 after a small box blur (the blur absorbs
 *      the ≤ 1px lateral tick shift that pixel-quantized angles introduce).
 *
 * Renders d4-o22-1 at depth 14 into the normal outputs/cache workspace
 * (cleared for that example+depth first, --refresh keeps it honest).
 *
 *   node scripts/tests/o22-ticks-parity-gates.ts
 */
import { execSync } from 'node:child_process';
import { readdirSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { readAccumulatorFile } from '../../src/render/accumulator.ts';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CACHE = `${ROOT}outputs/cache/`;
const ID = 'd4-o22-1', DEPTH = 14;

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) { console.log(`  ✓ ${name}`); return; }
  failures++;
  console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
}

const cacheFiles = () =>
  readdirSync(CACHE).filter((f) => f.startsWith(`${ID}-depth${DEPTH}-`) && f.endsWith('.acc'));

for (const f of cacheFiles()) unlinkSync(CACHE + f);

function render(drawMode: string): string {
  const before = new Set(cacheFiles());
  execSync(
    `node scripts/render/o22-flag-manifold.ts ${ID} ${DEPTH} ` +
    `--view circles --draw ${drawMode} --max-dim 1200 --refresh --no-preset`,
    { cwd: ROOT, stdio: 'pipe' },
  );
  const fresh = cacheFiles().filter((f) => !before.has(f));
  if (fresh.length !== 1) throw new Error(`expected 1 new cache file for ${drawMode}, got ${fresh.length}`);
  return CACHE + fresh[0];
}

console.log('Rendering both tick modes (depth 14)...');
const direct = readAccumulatorFile(render('ticks-direct')).acc;
const fast = readAccumulatorFile(render('ticks')).acc;

check('same dimensions', direct.width === fast.width && direct.height === fast.height,
  `${direct.width}×${direct.height} vs ${fast.width}×${fast.height}`);
check('single channel both', direct.channels === 1 && fast.channels === 1);

const W = direct.width, H = direct.height;
const a = direct.data, b = fast.data;

let massA = 0, massB = 0;
for (let i = 0; i < a.length; i++) { massA += a[i]; massB += b[i]; }
const massRatio = massB / massA;
check(`mass ratio ${massRatio.toFixed(4)} within 5%`, Math.abs(massRatio - 1) < 0.05);

/** 5×5 box blur to absorb sub-pixel tick placement differences. */
function blur(src: Float32Array): Float64Array {
  const R = 2, out = new Float64Array(src.length);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let dy = -R; dy <= R; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < W) s += src[yy * W + xx];
        }
      }
      out[y * W + x] = s;
    }
  }
  return out;
}

const ba = blur(a as Float32Array), bb = blur(b as Float32Array);
let sa = 0, sb = 0;
for (let i = 0; i < ba.length; i++) { sa += ba[i]; sb += bb[i]; }
const ma = sa / ba.length, mb = sb / bb.length;
let cov = 0, va = 0, vb = 0;
for (let i = 0; i < ba.length; i++) {
  const da = ba[i] - ma, db = bb[i] - mb;
  cov += da * db; va += da * da; vb += db * db;
}
const corr = cov / Math.sqrt(va * vb);
check(`blurred correlation ${corr.toFixed(4)} ≥ 0.95`, corr >= 0.95);

if (failures > 0) {
  console.error(`\n${failures} gate(s) FAILED`);
  process.exit(1);
}
console.log('\nAll o22 tick-parity gates passed.');
