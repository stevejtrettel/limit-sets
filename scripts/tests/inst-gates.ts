/**
 * Gates for the `.inst` point-cloud exporter (src/render/inst.ts).
 *
 * 1. Byte-level round-trip: write a small cloud with every optional block,
 *    then re-parse the file with an INDEPENDENT DataView parser written
 *    straight from the format spec — every header field, block value, and
 *    the exact total length must match (float32 bit-exact).
 * 2. Writer validation: bad radii / names / lengths must throw.
 * 3. Collector on a handmade contracting action (3 involution generators
 *    pulling toward the vertices of a triangle — a Sierpinski-like IFS):
 *    dedupe accounting (Σ hits = embedded count), output normalization
 *    (centered, longest axis = extent, exactly), radius floor, determinism.
 */

import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { writeInstFile, collectInstCloud, INST_MIN_RADIUS } from '../../src/render/inst.ts';
import type { GroupAction } from '../../src/core/group.ts';
import type { SceneEmbedding } from '../../src/core/scene.ts';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}

const dir = mkdtempSync(join(tmpdir(), 'inst-gates-'));

// ─── 1. Byte-level round-trip ───────────────────────────────────────────────

console.log('[inst-gates] writer round-trip');
{
  const positions = new Float32Array([0.5, -1.25, 2, 3, 4, -5.5, -0.125, 0, 1]);
  const radii = new Float32Array([0.5, 0.25, 1.5]);
  const colors = new Float32Array([1, 0, 0, 0, 0.5, 0, 0.03, 0.03, 1]);
  const orientations = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const hits = new Float32Array([1, 7, 42]);
  const mass = new Float32Array([0.1, 0.2, 0.3]);
  const provenance = 'inst-gates ✓ v1'; // multi-byte char: UTF-8 length ≠ char count
  const path = join(dir, 'roundtrip.inst');
  const bytes = writeInstFile(path, {
    positions, radii, colors, orientations,
    scalars: [{ name: 'hits', values: hits }, { name: 'mass', values: mass }],
    provenance,
  });

  const file = readFileSync(path);
  const dv = new DataView(file.buffer, file.byteOffset, file.byteLength);
  check('file length matches return value', file.length === bytes, `${file.length}`);

  check('magic', file.toString('ascii', 0, 4) === 'INST');
  check('version', dv.getUint32(4, true) === 1);
  check('N', dv.getUint32(8, true) === 3);
  check('flags = radii|colors|orientations', dv.getUint32(12, true) === 7);
  const aabbWant = [-0.125, -1.25, -5.5, 3, 4, 2]; // min xyz, max xyz — all exact in f32
  let aabbOk = true;
  for (let i = 0; i < 6; i++) aabbOk &&= dv.getFloat32(16 + 4 * i, true) === aabbWant[i];
  check('position AABB', aabbOk);

  const k = dv.getUint32(40, true);
  check('K = 2', k === 2);
  const name0 = file.subarray(44, 76), name1 = file.subarray(76, 108);
  check('column name 0 zero-padded to 32', name0.toString('utf8').replace(/\0+$/, '') === 'hits' && name0[31] === 0);
  check('column name 1 zero-padded to 32', name1.toString('utf8').replace(/\0+$/, '') === 'mass' && name1[31] === 0);

  const provLen = dv.getUint32(44 + 32 * k, true);
  const provBytes = Buffer.from(provenance, 'utf8');
  check('provenance byte length (UTF-8, unpadded)', provLen === provBytes.length, `${provLen}`);
  const provStart = 48 + 32 * k;
  const provPadded = provLen + ((-provLen % 4) + 4) % 4;
  check('provenance content + zero padding to ×4',
    file.subarray(provStart, provStart + provLen).equals(provBytes) &&
    file.subarray(provStart + provLen, provStart + provPadded).every((b) => b === 0));

  // Blocks in spec order: positions, radii, colors, orientations, scalars.
  let off = provStart + provPadded;
  const readBlock = (want: Float32Array, label: string): void => {
    let ok = true;
    for (let i = 0; i < want.length; i++) ok &&= dv.getFloat32(off + 4 * i, true) === want[i];
    check(`${label} block bit-exact`, ok);
    off += 4 * want.length;
  };
  readBlock(positions, 'positions');
  readBlock(radii, 'radii');
  readBlock(colors, 'colors');
  readBlock(orientations, 'orientations');
  readBlock(hits, 'scalar[hits]');
  readBlock(mass, 'scalar[mass]');
  check('no trailing bytes', off === file.length, `${off} vs ${file.length}`);
}

// ─── 2. Writer validation ───────────────────────────────────────────────────

console.log('[inst-gates] writer validation');
{
  const p3 = new Float32Array([0, 0, 0, 1, 1, 1, 2, 2, 2]);
  const throws = (fn: () => void): boolean => { try { fn(); return false; } catch { return true; } };
  const path = join(dir, 'invalid.inst');
  check('rejects zero-radius point', throws(() =>
    writeInstFile(path, { positions: p3, radii: new Float32Array([1, 0, 1]), provenance: 'x' })));
  check('rejects 32-byte column name', throws(() =>
    writeInstFile(path, { positions: p3, scalars: [{ name: 'a'.repeat(32), values: new Float32Array(3) }], provenance: 'x' })));
  check('rejects duplicate column names', throws(() =>
    writeInstFile(path, { positions: p3, scalars: [{ name: 'h', values: new Float32Array(3) }, { name: 'h', values: new Float32Array(3) }], provenance: 'x' })));
  check('rejects scalar length mismatch', throws(() =>
    writeInstFile(path, { positions: p3, scalars: [{ name: 'h', values: new Float32Array(2) }], provenance: 'x' })));
  check('rejects empty positions', throws(() =>
    writeInstFile(path, { positions: new Float32Array(0), provenance: 'x' })));
}

// ─── 3. Collector on a known contracting action ─────────────────────────────

console.log('[inst-gates] collector (triangle IFS)');
{
  // Three involution-coded generators g_i : x ↦ (x + v_i) / 2 pulling toward
  // the vertices v_i of a triangle in the z = 0 plane. The non-backtracking
  // orbit of a vertex fills a Sierpinski-like subset of the triangle's hull.
  const V = [[0, 0, 0], [4, 0, 0], [2, 3, 0]];
  const action: GroupAction = {
    numGenerators: 3,
    stateDim: 3,
    inverse: new Uint8Array([0, 1, 2]),
    apply(g, src, sOff, dst, dOff) {
      for (let a = 0; a < 3; a++) dst[dOff + a] = (src[sOff + a] + V[g][a]) / 2;
    },
  };
  const identity: SceneEmbedding = {
    stateDim: 3,
    embed(buf, off, out, outOff) {
      out[outOff] = buf[off]; out[outOff + 1] = buf[off + 1]; out[outOff + 2] = buf[off + 2];
      return true;
    },
    label: 'id', pretty: 'identity ℝ³',
  };
  const basepoint = new Float64Array(V[0]); // a fixed point of g₀ = a limit point

  const depth = 12, res = 256, extent = 16;
  const cloud = collectInstCloud(action, basepoint, depth, identity, { res, extent, log: () => {} });

  // Node count of the non-backtracking tree: 1 + 3·2^(d-1) summed.
  let wantNodes = 1;
  for (let d = 1, layer = 3; d <= depth; d++, layer *= 2) wantNodes += layer;
  check('visits every orbit node', cloud.nodes === wantNodes, `${cloud.nodes}`);
  check('identity embedding accepts all nodes', cloud.embedded === cloud.nodes);
  check('dedupe collapses revisits', cloud.count < cloud.nodes && cloud.count > 100, `${cloud.count} kept`);
  check('bounded set: nothing cropped', cloud.cropped === 0);
  check('nothing truncated', cloud.truncated === 0);

  let hitSum = 0;
  for (let i = 0; i < cloud.count; i++) hitSum += cloud.hits[i];
  check('Σ hits = embedded count', hitSum === cloud.embedded, `${hitSum}`);

  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < cloud.count; i++) {
    for (let a = 0; a < 3; a++) {
      const v = cloud.positions[i * 3 + a];
      lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v);
    }
  }
  const outExt = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  check('longest output axis = extent', Math.abs(outExt - extent) < 1e-3, outExt.toFixed(5));
  let centered = true;
  for (let a = 0; a < 3; a++) centered &&= Math.abs(lo[a] + hi[a]) < 1e-3;
  check('output centered at origin', centered);
  check('planar set stays planar', lo[2] === 0 && hi[2] === 0);

  const r = cloud.radii[0];
  let radiiConst = true;
  for (let i = 0; i < cloud.count; i++) radiiConst &&= cloud.radii[i] === r;
  check('radii constant and ≥ floor', radiiConst && r >= INST_MIN_RADIUS, r.toFixed(4));
  check('radius = radiusFactor·cell as promised', Math.abs(cloud.radius - Math.max(INST_MIN_RADIUS, 0.7 * cloud.cell)) < 1e-12);

  // Determinism: a second run must reproduce the file byte-for-byte.
  const cloud2 = collectInstCloud(action, basepoint, depth, identity, { res, extent, log: () => {} });
  const pa = join(dir, 'a.inst'), pb = join(dir, 'b.inst');
  writeInstFile(pa, { positions: cloud.positions, radii: cloud.radii, scalars: [{ name: 'hits', values: cloud.hits }], provenance: 'det' });
  writeInstFile(pb, { positions: cloud2.positions, radii: cloud2.radii, scalars: [{ name: 'hits', values: cloud2.hits }], provenance: 'det' });
  check('deterministic byte-for-byte', readFileSync(pa).equals(readFileSync(pb)));
}

console.log(failures === 0 ? '[inst-gates] ALL PASS' : `[inst-gates] ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
