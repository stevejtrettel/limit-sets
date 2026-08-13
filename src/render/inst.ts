/**
 * `.inst` point-cloud export — limit set → sphere cloud for the path tracer.
 *
 * Two halves, both group-agnostic:
 *
 *   writeInstFile     — the binary format (version 1, little-endian, all
 *                       payload float32). Layout per the writer's one-pager:
 *                       'INST' magic · version · N · flags · position AABB ·
 *                       K scalar column names (32-byte slots) · provenance ·
 *                       then positions | radii | colors | orientations |
 *                       scalar blocks, each present iff flagged/declared.
 *
 *   collectInstCloud  — streams the DFS orbit through a SceneEmbedding and
 *                       dedupes the embedded ℝ³ points on a voxel grid. Each
 *                       kept point is the FIRST orbit point to land in its
 *                       voxel (not the voxel center — preserves fine
 *                       structure); the per-voxel visit count comes along as
 *                       a `hits` scalar, which is exactly the density the 2D
 *                       renders tone-map. Output is centered at the origin
 *                       and uniformly rescaled so the longest bbox axis is
 *                       `extent` (the format wants clouds ~5–20 units across
 *                       with radii ≥ 0.01; projective-chart coordinates are
 *                       often far smaller, so positions are scaled up rather
 *                       than radii shrunk down).
 *
 * The voxel cell is sized off a PERCENTILE bbox of the pilot orbit, not the
 * raw min/max — a chart embedding sends points near its singular hyperplane
 * arbitrarily far away, and a handful of those spurs would otherwise stretch
 * the grid until the actual limit set fell into a few voxels (the same reason
 * the 2D autofit percentile-trims). The grid covers the percentile box grown
 * by `crop` (clipped to the true bbox, so bounded sets are never cropped);
 * embedded points beyond that are chart blow-ups, dropped and counted.
 */

import { writeFileSync } from 'node:fs';
import { endianness } from 'node:os';

import type { GroupAction } from '../core/group.ts';
import { streamOrbit, totalNodes } from '../core/orbit.ts';
import type { SceneEmbedding } from '../core/scene.ts';
import { createProgress, formatCount } from './progress.ts';

// ─── Binary writer ──────────────────────────────────────────────────────────

/** Renderer-side hard limits (see the format one-pager). */
export const INST_MAX_POINTS = 4_000_000;
export const INST_MIN_RADIUS = 0.01;

export interface InstScalarColumn {
  /** 1–31 bytes of UTF-8; unique within the file. */
  name: string;
  values: Float32Array; // length N
}

export interface InstCloud {
  positions: Float32Array;      // 3N, world-space centers
  radii?: Float32Array;         // N, all > 0
  colors?: Float32Array;        // 3N, LINEAR RGB
  orientations?: Float32Array;  // 4N, unit quaternions [x,y,z,w]
  scalars?: readonly InstScalarColumn[];
  /** Short who/when/from-what string — stamped into exported images. */
  provenance: string;
}

/** Serialize a cloud to `path`. Returns the exact byte length written. */
export function writeInstFile(path: string, cloud: InstCloud): number {
  if (endianness() !== 'LE') {
    throw new Error('writeInstFile assumes a little-endian host (typed-array blocks are written raw)');
  }
  const { positions, radii, colors, orientations, provenance } = cloud;
  const scalars = cloud.scalars ?? [];

  if (positions.length === 0 || positions.length % 3 !== 0) {
    throw new Error(`positions length ${positions.length} is not a positive multiple of 3`);
  }
  const n = positions.length / 3;
  if (n > INST_MAX_POINTS) {
    throw new Error(`${n.toLocaleString()} points exceeds the ${INST_MAX_POINTS.toLocaleString()} ceiling`);
  }
  if (radii) {
    if (radii.length !== n) throw new Error(`radii length ${radii.length} ≠ N=${n}`);
    for (let i = 0; i < n; i++) if (!(radii[i] > 0)) throw new Error(`radius[${i}] = ${radii[i]} must be > 0`);
  }
  if (colors && colors.length !== 3 * n) throw new Error(`colors length ${colors.length} ≠ 3N=${3 * n}`);
  if (orientations && orientations.length !== 4 * n) throw new Error(`orientations length ${orientations.length} ≠ 4N=${4 * n}`);
  const seenNames = new Set<string>();
  for (const col of scalars) {
    const nb = Buffer.byteLength(col.name, 'utf8');
    if (nb < 1 || nb > 31) throw new Error(`scalar column name '${col.name}' must be 1–31 UTF-8 bytes (got ${nb})`);
    if (seenNames.has(col.name)) throw new Error(`duplicate scalar column name '${col.name}'`);
    seenNames.add(col.name);
    if (col.values.length !== n) throw new Error(`scalar '${col.name}' length ${col.values.length} ≠ N=${n}`);
  }

  // AABB of the positions as stored (already float32), not inflated by radii.
  const aabb = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) {
      const v = positions[i * 3 + a];
      if (v < aabb[a]) aabb[a] = v;
      if (v > aabb[3 + a]) aabb[3 + a] = v;
    }
  }

  const flags = (radii ? 1 : 0) | (colors ? 2 : 0) | (orientations ? 4 : 0);
  const k = scalars.length;
  const prov = Buffer.from(provenance, 'utf8');
  const provPadded = prov.length + ((-prov.length % 4) + 4) % 4;

  const headerLen = 44 + 32 * k + 4 + provPadded;
  const blocks: Float32Array[] = [positions];
  if (radii) blocks.push(radii);
  if (colors) blocks.push(colors);
  if (orientations) blocks.push(orientations);
  for (const col of scalars) blocks.push(col.values);
  const totalLen = headerLen + blocks.reduce((s, b) => s + b.byteLength, 0);

  const buf = Buffer.alloc(totalLen); // zero-filled: name/provenance padding comes free
  buf.write('INST', 0, 'ascii');
  buf.writeUInt32LE(1, 4);
  buf.writeUInt32LE(n, 8);
  buf.writeUInt32LE(flags, 12);
  Buffer.from(aabb.buffer, aabb.byteOffset, aabb.byteLength).copy(buf, 16);
  buf.writeUInt32LE(k, 40);
  for (let i = 0; i < k; i++) buf.write(scalars[i].name, 44 + 32 * i, 'utf8');
  buf.writeUInt32LE(prov.length, 44 + 32 * k);
  prov.copy(buf, 48 + 32 * k);
  let off = headerLen;
  for (const b of blocks) {
    Buffer.from(b.buffer, b.byteOffset, b.byteLength).copy(buf, off);
    off += b.byteLength;
  }

  writeFileSync(path, buf);
  return totalLen;
}

// ─── Orbit → deduped cloud ──────────────────────────────────────────────────

export interface CollectOptions {
  /** Dedupe voxels along the longest PERCENTILE-bbox axis. Default 1024. */
  res?: number;
  /** Output extent of the longest bbox axis, world units. Default 20. */
  extent?: number;
  /** Sphere radius as a fraction of the (rescaled) voxel cell. Default 0.7;
   *  the result is floored at INST_MIN_RADIUS either way. */
  radiusFactor?: number;
  /** Grid box = percentile box grown by this factor about its center (then
   *  clipped to the true pilot bbox). Points beyond it are dropped. Default 2. */
  crop?: number;
  /** Stop keeping NEW voxels past this many points. Default INST_MAX_POINTS. */
  maxPoints?: number;
  /** DFS depth of the bbox-estimation pilot passes. Default min(depth, 12). */
  pilotDepth?: number;
  log?: (msg: string) => void;
}

export interface CollectedCloud {
  positions: Float32Array; // 3·count, centered, longest axis = extent
  radii: Float32Array;     // count, constant
  hits: Float32Array;      // count, orbit visits per voxel (Σ = embedded − cropped)
  count: number;
  /** Orbit nodes visited / nodes the embedding accepted. */
  nodes: number;
  embedded: number;
  /** Embedded points outside the grid box (chart blow-ups), dropped. */
  cropped: number;
  /** Distinct voxels dropped after maxPoints was reached (0 = complete). */
  truncated: number;
  /** Voxel cell size and sphere radius, in OUTPUT units. */
  cell: number;
  radius: number;
}

/** Per-side trim of the percentile bbox (fraction of pilot orbit mass). */
const PERCENTILE_TRIM = 0.005;
const HIST_BINS = 4096;

/**
 * Stream the depth-`depth` orbit of `basepoint` through `embedding` and dedupe
 * on a voxel grid. Since the basepoint lies on Λ and Λ is invariant, every
 * orbit point is a limit-set point — the pilot passes exist only to bound Λ so
 * the grid can be laid out before the full pass. See the header comment for
 * why the grid comes from a percentile bbox, not the raw min/max.
 */
export function collectInstCloud(
  action: GroupAction,
  basepoint: Float64Array,
  depth: number,
  embedding: SceneEmbedding,
  opts: CollectOptions = {},
): CollectedCloud {
  const res = Math.min(8192, Math.max(16, opts.res ?? 1024));
  const extent = opts.extent ?? 20;
  const radiusFactor = opts.radiusFactor ?? 0.7;
  const crop = Math.max(1, opts.crop ?? 2);
  const maxPoints = Math.min(INST_MAX_POINTS, opts.maxPoints ?? INST_MAX_POINTS);
  const log = opts.log ?? (() => {});
  const p = new Float64Array(3);

  // Pilot pass A: raw bbox of the embedded pilot orbit.
  const pilotDepth = Math.min(depth, opts.pilotDepth ?? 12);
  const rawLo = [Infinity, Infinity, Infinity], rawHi = [-Infinity, -Infinity, -Infinity];
  let pilotKept = 0;
  streamOrbit(action, basepoint, pilotDepth, (vecs, off) => {
    if (!embedding.embed(vecs, off, p, 0)) return;
    pilotKept++;
    for (let a = 0; a < 3; a++) {
      if (p[a] < rawLo[a]) rawLo[a] = p[a];
      if (p[a] > rawHi[a]) rawHi[a] = p[a];
    }
  });
  if (pilotKept === 0) throw new Error('collectInstCloud: pilot orbit produced no embeddable points');
  if (!(Math.max(rawHi[0] - rawLo[0], rawHi[1] - rawLo[1], rawHi[2] - rawLo[2]) > 0)) {
    throw new Error('collectInstCloud: pilot orbit is a single point — nothing to export');
  }

  // Pilot pass B: per-axis histograms over the raw bbox → percentile bbox.
  const hist = [new Uint32Array(HIST_BINS), new Uint32Array(HIST_BINS), new Uint32Array(HIST_BINS)];
  streamOrbit(action, basepoint, pilotDepth, (vecs, off) => {
    if (!embedding.embed(vecs, off, p, 0)) return;
    for (let a = 0; a < 3; a++) {
      const span = rawHi[a] - rawLo[a];
      const b = span > 0 ? Math.min(HIST_BINS - 1, Math.floor(((p[a] - rawLo[a]) / span) * HIST_BINS)) : 0;
      hist[a][b]++;
    }
  });
  const pctLo = [0, 0, 0], pctHi = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    const span = rawHi[a] - rawLo[a];
    const target = PERCENTILE_TRIM * pilotKept;
    let cum = 0, lo = 0;
    while (lo < HIST_BINS - 1 && cum + hist[a][lo] < target) cum += hist[a][lo++];
    cum = 0; let hi = HIST_BINS - 1;
    while (hi > lo && cum + hist[a][hi] < target) cum += hist[a][hi--];
    pctLo[a] = rawLo[a] + (lo / HIST_BINS) * span;
    pctHi[a] = rawLo[a] + ((hi + 1) / HIST_BINS) * span;
  }

  // Cell from the percentile mass; grid box = percentile box grown by `crop`,
  // clipped to the raw bbox (bounded sets thus keep every point), padded a hair
  // so boundary points never fall out through float rounding.
  const pctMaxExt = Math.max(pctHi[0] - pctLo[0], pctHi[1] - pctLo[1], pctHi[2] - pctLo[2]);
  const cell0 = pctMaxExt / res;
  const gLo = [0, 0, 0], gHi = [0, 0, 0], dims = [1, 1, 1];
  for (let a = 0; a < 3; a++) {
    const c = (pctLo[a] + pctHi[a]) / 2, h = (pctHi[a] - pctLo[a]) / 2;
    gLo[a] = Math.max(rawLo[a], c - crop * h) - 0.5 * cell0;
    gHi[a] = Math.min(rawHi[a], c + crop * h) + 0.5 * cell0;
    dims[a] = Math.max(1, Math.ceil((gHi[a] - gLo[a]) / cell0));
  }
  const [nx, ny, nz] = dims;
  log(`  pilot (depth ${pilotDepth}, ${pilotKept.toLocaleString()} pts): raw bbox ` +
      `[${rawLo[0].toFixed(3)}, ${rawHi[0].toFixed(3)}] × [${rawLo[1].toFixed(3)}, ${rawHi[1].toFixed(3)}] × ` +
      `[${rawLo[2].toFixed(3)}, ${rawHi[2].toFixed(3)}]`);
  log(`  grid box (${(PERCENTILE_TRIM * 100).toFixed(1)}% trim, crop ×${crop}): ` +
      `[${gLo[0].toFixed(3)}, ${gHi[0].toFixed(3)}] × [${gLo[1].toFixed(3)}, ${gHi[1].toFixed(3)}] × ` +
      `[${gLo[2].toFixed(3)}, ${gHi[2].toFixed(3)}]  grid ${nx}×${ny}×${nz}`);

  // Full pass: voxel-dedupe, keeping the first point per voxel + a visit count.
  let cap = 1 << 16;
  let raw = new Float64Array(cap * 3);
  let hitCounts = new Uint32Array(cap);
  const voxelToIdx = new Map<number, number>();
  let count = 0, embedded = 0, cropped = 0, truncated = 0;
  const total = totalNodes(action.numGenerators, depth);
  const prog = createProgress({ total, label: 'DFS', extra: () => `kept ${formatCount(count)}` });
  streamOrbit(action, basepoint, depth, (vecs, off) => {
    prog.tick();
    if (!embedding.embed(vecs, off, p, 0)) return;
    embedded++;
    if (p[0] < gLo[0] || p[0] > gHi[0] || p[1] < gLo[1] || p[1] > gHi[1] || p[2] < gLo[2] || p[2] > gHi[2]) {
      cropped++;
      return;
    }
    const ix = Math.min(nx - 1, Math.floor((p[0] - gLo[0]) / cell0));
    const iy = Math.min(ny - 1, Math.floor((p[1] - gLo[1]) / cell0));
    const iz = Math.min(nz - 1, Math.floor((p[2] - gLo[2]) / cell0));
    const key = (ix * ny + iy) * nz + iz;
    const idx = voxelToIdx.get(key);
    if (idx !== undefined) { hitCounts[idx]++; return; }
    if (count >= maxPoints) { truncated++; return; }
    if (count === cap) {
      cap *= 2;
      const r2 = new Float64Array(cap * 3); r2.set(raw); raw = r2;
      const h2 = new Uint32Array(cap); h2.set(hitCounts); hitCounts = h2;
    }
    voxelToIdx.set(key, count);
    raw[count * 3] = p[0]; raw[count * 3 + 1] = p[1]; raw[count * 3 + 2] = p[2];
    hitCounts[count] = 1;
    count++;
  });
  prog.done();

  // Center on the KEPT points' bbox and rescale its longest axis to `extent`.
  let kxLo = Infinity, kyLo = Infinity, kzLo = Infinity;
  let kxHi = -Infinity, kyHi = -Infinity, kzHi = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = raw[i * 3], y = raw[i * 3 + 1], z = raw[i * 3 + 2];
    if (x < kxLo) kxLo = x; if (x > kxHi) kxHi = x;
    if (y < kyLo) kyLo = y; if (y > kyHi) kyHi = y;
    if (z < kzLo) kzLo = z; if (z > kzHi) kzHi = z;
  }
  const keptExt = Math.max(kxHi - kxLo, kyHi - kyLo, kzHi - kzLo);
  const scale = keptExt > 0 ? extent / keptExt : 1;
  const cx = (kxLo + kxHi) / 2, cy = (kyLo + kyHi) / 2, cz = (kzLo + kzHi) / 2;

  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3]     = (raw[i * 3]     - cx) * scale;
    positions[i * 3 + 1] = (raw[i * 3 + 1] - cy) * scale;
    positions[i * 3 + 2] = (raw[i * 3 + 2] - cz) * scale;
  }
  const cell = cell0 * scale;
  const radius = Math.max(INST_MIN_RADIUS, radiusFactor * cell);
  const radii = new Float32Array(count).fill(radius);
  const hits = new Float32Array(count);
  for (let i = 0; i < count; i++) hits[i] = hitCounts[i];

  return { positions, radii, hits, count, nodes: prog.count, embedded, cropped, truncated, cell, radius };
}
